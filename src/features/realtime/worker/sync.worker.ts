/// <reference lib="webworker" />
/**
 * @INFO: Realtime (peer-to-peer CRDT) engine - runs in a Web Worker, driven from the UI thread via Comlink.
 *
 * Owns: the Yjs docs + their IndexedDB persistence (y-indexeddb), CRDT merging, signaling (BroadcastChannel or
 * WebSocket), presence, leader election, the mesh policy, and the optional leader->backend upstream socket.
 *
 * Does NOT own the RTCPeerConnection/RTCDataChannel objects: browsers don't expose WebRTC inside workers.
 * The UI thread's `PeerMesh` is a thin transport; this worker tells it which peers to connect to ('connect-peer'),
 * what bytes to send ('send'), and receives incoming bytes through `onPeerData()`.
 */
import * as Comlink from 'comlink';
import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';

import { DirectMessageDoc, SocialDoc, directChannelId, isParticipantOf } from '../crdt/socialDoc';
import { decodeMessage, encodeMessage, MessageKind } from '../protocol/wire';
import { createSignalingChannel } from '../signaling/signaling';
import {
  PRESENCE_INTERVAL_MS,
  choosePeersToConnect,
  electLeader,
  findStalePeers,
  isInitiator,
} from '../election/leaderElection';
import { UpstreamSync } from './upstreamSync';
import { newId, newUlidString } from '@/shared/lib/ulid';
import { MAX_DIRECT_MESSAGE_CHARACTERS } from '@/shared/config/constants';

import type { PeerRecord } from '../election/leaderElection';
import type { SignalingChannel } from '../signaling/signaling';
import type {
  PostRef,
  RealtimeInitConfig,
  RealtimeKey,
  RtcSignalPayload,
  SignalMessage,
  WorkerToMainEvent,
} from '../types';
import type { DirectMessageChannel, MeshStatus, ReactionKind, UserSummary } from '@/shared/types/domain';

type DocEntry = { name: string; doc: Y.Doc; persistence: IndexeddbPersistence };
type Subscription = { key: RealtimeKey; callback: (value: unknown) => void; lastJson: string };
type EmitFn = (event: WorkerToMainEvent) => void;

const PUBLIC_DOC = 'public';
const RECOMPUTE_DELAY_MS = 30;
const UPSTREAM_ORIGIN = 'upstream';

class SyncEngine {
  private config: RealtimeInitConfig | null = null;
  private emit: EmitFn = () => {};
  private peerId = '';
  private social: SocialDoc | null = null;
  private readonly docs = new Map<string, DocEntry>();
  private readonly peers = new Map<string, PeerRecord>();
  private readonly connected = new Set<string>();
  private readonly desired = new Set<string>();
  private readonly subscriptions = new Map<number, Subscription>();
  private signaling: SignalingChannel | null = null;
  private upstream: UpstreamSync | null = null;
  private leaderPeerId: string | null = null;
  private presenceTimer: ReturnType<typeof setInterval> | undefined;
  private recomputeTimer: ReturnType<typeof setTimeout> | undefined;
  private nextSubscriptionId = 1;

  /* ------------------------------------------------------------ */
  /* lifecycle                                                     */
  /* ------------------------------------------------------------ */

  async init(config: RealtimeInitConfig, emit: EmitFn): Promise<{ peerId: string }> {
    if (this.config) {
      await this.shutdown();
    }

    this.config = config;
    this.emit = emit;
    /* @INFO: ULID string -> sorts by creation time, which leader election relies on */
    this.peerId = newUlidString();

    const publicEntry = this.openDoc(PUBLIC_DOC);
    await publicEntry.persistence.whenSynced;
    this.social = new SocialDoc(publicEntry.doc, this.peerId);

    this.ensureDirectChannelDocs();

    this.signaling = createSignalingChannel(config.signalingUrl);
    this.signaling.onMessage((message) => this.handleSignal(message));

    this.sendPresence();
    this.presenceTimer = setInterval(() => {
      this.sendPresence();
      this.pruneStalePeers();
    }, PRESENCE_INTERVAL_MS);

    this.updateMesh();
    return { peerId: this.peerId };
  }

  async shutdown(): Promise<void> {
    clearInterval(this.presenceTimer);
    clearTimeout(this.recomputeTimer);

    if (this.signaling && this.peerId) {
      this.signaling.send({ type: 'bye', from: this.peerId });
    }
    this.signaling?.close();
    this.signaling = null;

    this.upstream?.close();
    this.upstream = null;

    this.desired.forEach((peerId) => this.emit({ type: 'disconnect-peer', peerId }));
    this.desired.clear();
    this.connected.clear();
    this.peers.clear();
    this.subscriptions.clear();

    await Promise.all([...this.docs.values()].map(async ({ doc, persistence }) => {
      await persistence.destroy();
      doc.destroy();
    }));
    this.docs.clear();

    this.social = null;
    this.config = null;
    this.leaderPeerId = null;
  }

  /* ------------------------------------------------------------ */
  /* docs + persistence                                            */
  /* ------------------------------------------------------------ */

  private openDoc(name: string): DocEntry {
    const existing = this.docs.get(name);
    if (existing) return existing;

    const doc = new Y.Doc();
    /* @INFO: one IndexedDB database per user + doc, so two accounts on one browser never share DM content */
    const persistence = new IndexeddbPersistence(`twitter-lite:${this.config!.user.id}:${name}`, doc);
    const entry: DocEntry = { name, doc, persistence };
    this.docs.set(name, entry);

    doc.on('update', (update: Uint8Array, origin: unknown) => this.onDocUpdate(name, update, origin));
    persistence.whenSynced.then(() => this.scheduleRecompute());
    return entry;
  }

  private ensureDirectChannelDocs() {
    if (!this.social || !this.config) return;
    this.social.directChannels(this.config.user.id).forEach((channel) => {
      if (!this.docs.has(channel.id)) {
        const entry = this.openDoc(channel.id);
        /* @INFO: a newly discovered conversation - ask connected participants for its content */
        this.connected.forEach((peerId) => {
          if (this.canShare(channel.id, peerId)) {
            this.sendTo(peerId, encodeMessage(MessageKind.SyncStep1, channel.id, Y.encodeStateVector(entry.doc)));
          }
        });
      }
    });
  }

  private dmDoc(channelId: string): DirectMessageDoc | null {
    const entry = this.docs.get(channelId);
    return entry ? new DirectMessageDoc(entry.doc, this.peerId) : null;
  }

  /** Public doc -> any peer. A conversation doc -> only peers whose user takes part in it. */
  private canShare(docName: string, peerId: string): boolean {
    if (docName === PUBLIC_DOC) return true;
    const peer = this.peers.get(peerId);
    return Boolean(peer) && isParticipantOf(docName, peer!.userId) && isParticipantOf(docName, this.config!.user.id);
  }

  private onDocUpdate(docName: string, update: Uint8Array, origin: unknown) {
    /* @INFO: gossip - forward to every connected peer except the one it came from. Yjs ignores updates it
       already has (no 'update' event fires for them), so forwarding always terminates. */
    this.connected.forEach((peerId) => {
      if (peerId !== origin && this.canShare(docName, peerId)) {
        this.sendTo(peerId, encodeMessage(MessageKind.Update, docName, update));
      }
    });

    if (docName === PUBLIC_DOC && this.upstream && origin !== UPSTREAM_ORIGIN) {
      this.upstream.send(encodeMessage(MessageKind.Update, docName, update));
    }

    if (docName === PUBLIC_DOC) {
      this.ensureDirectChannelDocs();
    }
    this.scheduleRecompute();
  }

  private sendTo(peerId: string, frame: Uint8Array) {
    this.emit(Comlink.transfer({ type: 'send', peerId, bytes: frame }, [frame.buffer as ArrayBuffer]));
  }

  /* ------------------------------------------------------------ */
  /* transport bridge (called by the UI thread's PeerMesh)         */
  /* ------------------------------------------------------------ */

  onPeerChannelOpen(peerId: string) {
    this.connected.add(peerId);
    this.docs.forEach(({ name, doc }) => {
      if (this.canShare(name, peerId)) {
        this.sendTo(peerId, encodeMessage(MessageKind.SyncStep1, name, Y.encodeStateVector(doc)));
      }
    });
    this.scheduleRecompute();
  }

  onPeerChannelClosed(peerId: string) {
    this.connected.delete(peerId);
    this.scheduleRecompute();
  }

  onPeerData(peerId: string, bytes: Uint8Array) {
    this.applyFrame(bytes, peerId);
  }

  private applyFrame(bytes: Uint8Array, origin: string) {
    const message = decodeMessage(bytes);
    if (!message || !this.config) return;

    const fromUpstream = origin === UPSTREAM_ORIGIN;
    if (!fromUpstream && !this.canShare(message.docName, origin)) {
      return; /* a peer that isn't part of this conversation - ignore */
    }
    if (fromUpstream && message.docName !== PUBLIC_DOC) {
      return;
    }

    const entry = this.docs.get(message.docName)
      ?? (isParticipantOf(message.docName, this.config.user.id) ? this.openDoc(message.docName) : null);
    if (!entry) return;

    switch (message.kind) {
    case MessageKind.SyncStep1: {
      const missing = Y.encodeStateAsUpdate(entry.doc, message.payload);
      const reply = encodeMessage(MessageKind.SyncStep2, message.docName, missing);
      if (fromUpstream) {
        this.upstream?.send(reply);
      } else {
        this.sendTo(origin, reply);
      }
      break;
    }
    case MessageKind.SyncStep2:
    case MessageKind.Update:
      /* @INFO: the CRDT merge - order/duplication of incoming updates doesn't matter */
      Y.applyUpdate(entry.doc, message.payload, origin);
      break;
    }
  }

  sendRtcSignal(to: string, payload: RtcSignalPayload) {
    this.signaling?.send({ type: 'rtc', from: this.peerId, to, payload });
  }

  /* ------------------------------------------------------------ */
  /* signaling, presence, election, mesh                           */
  /* ------------------------------------------------------------ */

  private dmPartnerIds(): string[] {
    if (!this.social || !this.config) return [];
    const me = this.config.user.id;
    return [...new Set(this.social.directChannels(me).flatMap((channel) => channel.participantIds))].filter((id) => id !== me);
  }

  private sendPresence() {
    if (!this.signaling || !this.config) return;
    this.signaling.send({
      type: 'presence',
      from: this.peerId,
      userId: this.config.user.id,
      handle: this.config.user.handle,
      sharesWith: this.dmPartnerIds(),
    });
  }

  private handleSignal(message: SignalMessage) {
    if (message.from === this.peerId) return;

    switch (message.type) {
    case 'presence': {
      const isNew = !this.peers.has(message.from);
      this.peers.set(message.from, {
        peerId: message.from,
        userId: message.userId,
        lastSeen: Date.now(),
        sharesWith: message.sharesWith,
      });
      if (isNew) {
        /* @INFO: answer right away so the newcomer learns about us without waiting a full interval */
        this.sendPresence();
        this.updateMesh();
      }
      break;
    }
    case 'bye':
      this.removePeer(message.from);
      break;
    case 'rtc':
      if (message.to === this.peerId) {
        this.emit({ type: 'rtc-signal', from: message.from, payload: message.payload });
      }
      break;
    }
  }

  private pruneStalePeers() {
    const stale = findStalePeers(this.peers.values(), Date.now());
    stale.forEach((peerId) => this.removePeer(peerId));
    if (stale.length === 0) {
      this.updateMesh();
    }
  }

  private removePeer(peerId: string) {
    if (!this.peers.delete(peerId)) return;
    this.connected.delete(peerId);
    if (this.desired.delete(peerId)) {
      this.emit({ type: 'disconnect-peer', peerId });
    }
    this.updateMesh();
  }

  private updateMesh() {
    if (!this.config) return;

    const leader = electLeader([this.peerId, ...this.peers.keys()]);
    if (leader !== this.leaderPeerId) {
      this.leaderPeerId = leader;
      this.onLeadershipChanged();
    }

    const wanted = choosePeersToConnect({
      selfPeerId: this.peerId,
      selfUserId: this.config.user.id,
      selfSharesWith: this.dmPartnerIds(),
      peers: [...this.peers.values()],
      leaderPeerId: leader,
    });
    const wantedSet = new Set(wanted);

    wanted.forEach((peerId) => {
      if (!this.desired.has(peerId)) {
        this.desired.add(peerId);
        this.emit({ type: 'connect-peer', peerId, initiator: isInitiator(this.peerId, peerId) });
      }
    });

    [...this.desired].forEach((peerId) => {
      if (!wantedSet.has(peerId)) {
        this.desired.delete(peerId);
        this.emit({ type: 'disconnect-peer', peerId });
      }
    });

    this.scheduleRecompute();
  }

  /** The leader is the only peer holding the backend socket (when one is configured) */
  private onLeadershipChanged() {
    const isLeader = this.leaderPeerId === this.peerId;
    const upstreamUrl = this.config?.upstreamUrl;

    if (isLeader && upstreamUrl && !this.upstream) {
      const publicDoc = this.docs.get(PUBLIC_DOC)!.doc;
      this.upstream = new UpstreamSync(
        upstreamUrl,
        () => Y.encodeStateVector(publicDoc),
        (frame) => this.applyFrame(frame, UPSTREAM_ORIGIN)
      );
    } else if (!isLeader && this.upstream) {
      this.upstream.close();
      this.upstream = null;
    }
  }

  meshStatus(): MeshStatus {
    return {
      selfPeerId: this.peerId,
      leaderPeerId: this.leaderPeerId,
      isLeader: this.leaderPeerId === this.peerId,
      connectedPeerIds: [...this.connected],
      knownPeerCount: this.peers.size + 1,
      signaling: this.signaling?.kind ?? 'broadcast-channel',
    };
  }

  /* ------------------------------------------------------------ */
  /* domain actions                                                */
  /* ------------------------------------------------------------ */

  private me(): UserSummary {
    if (!this.config || !this.social) {
      throw new Error('realtime engine is not initialised');
    }
    return this.config.user;
  }

  follow(target: UserSummary): boolean {
    return this.social!.follow(this.me(), target.id);
  }

  unfollow(targetUserId: string): boolean {
    return this.social!.unfollow(this.me().id, targetUserId);
  }

  react(post: PostRef, kind: ReactionKind, on: boolean): boolean {
    return this.social!.react(post, kind, this.me(), on);
  }

  notifyMentions(recipientIds: string[], post: PostRef) {
    this.social!.mention(recipientIds, post, this.me());
  }

  notifyReply(parentAuthorId: string, reply: PostRef) {
    this.social!.reply(parentAuthorId, reply, this.me());
  }

  markNotificationsRead() {
    this.social!.markNotificationsRead(this.me().id);
  }

  openDirectChannel(other: UserSummary): string {
    const me = this.me();
    const channelId = directChannelId(me.id, other.id);
    const channel: DirectMessageChannel = {
      id: channelId,
      participantIds: [me.id, other.id],
      participants: [me, other],
      createdAt: new Date().toISOString(),
    };

    this.social!.registerDirectChannel(channel);
    this.openDoc(channelId);
    this.sendPresence();
    this.updateMesh();
    return channelId;
  }

  sendDirectMessage(channelId: string, content: string): boolean {
    const me = this.me();
    const text = content.trim();
    if (!isParticipantOf(channelId, me.id) || text.length === 0 || text.length > MAX_DIRECT_MESSAGE_CHARACTERS) {
      return false;
    }

    const conversation = this.dmDoc(channelId) ?? new DirectMessageDoc(this.openDoc(channelId).doc, this.peerId);
    conversation.append({ id: newId(), channelId, authorId: me.id, content: text, createdAt: new Date().toISOString() });

    const recipients = channelId.slice(3).split('.').filter((id) => id !== me.id);
    this.social!.bumpUnreadMessages(recipients, me, channelId, text.slice(0, 80));
    return true;
  }

  markChannelRead(channelId: string) {
    const me = this.me();
    const conversation = this.dmDoc(channelId);
    if (!conversation) return;
    const unread = conversation.markRead(me.id);
    if (unread > 0) {
      this.social!.clearUnreadMessages(me.id, unread);
    }
  }

  /* ------------------------------------------------------------ */
  /* subscriptions (pushed to the UI thread when values change)    */
  /* ------------------------------------------------------------ */

  subscribe(key: RealtimeKey, callback: (value: unknown) => void): number {
    const id = this.nextSubscriptionId;
    this.nextSubscriptionId += 1;

    const value = this.compute(key);
    const subscription: Subscription = { key, callback, lastJson: JSON.stringify(value) };
    this.subscriptions.set(id, subscription);
    callback(value);
    return id;
  }

  unsubscribe(id: number) {
    this.subscriptions.delete(id);
  }

  private compute(key: RealtimeKey): unknown {
    if (key.type === 'mesh') {
      return this.meshStatus();
    }
    if (!this.social || !this.config) {
      return null;
    }

    const me = this.config.user.id;
    switch (key.type) {
    case 'followers':
      return this.social.followers(key.userId, me);
    case 'reactions':
      return this.social.reactions(key.postId, key.kind, me);
    case 'notifications':
      return this.social.notifications(me);
    case 'badges':
      return this.social.badges(me);
    case 'dm-channels':
      return this.social.directChannels(me);
    case 'dm-messages':
      return this.dmDoc(key.channelId)?.list() ?? [];
    }
  }

  private scheduleRecompute() {
    if (this.recomputeTimer !== undefined) return;
    this.recomputeTimer = setTimeout(() => {
      this.recomputeTimer = undefined;
      this.subscriptions.forEach((subscription) => {
        const value = this.compute(subscription.key);
        const json = JSON.stringify(value);
        if (json !== subscription.lastJson) {
          subscription.lastJson = json;
          subscription.callback(value);
        }
      });
    }, RECOMPUTE_DELAY_MS);
  }
}

const engine = new SyncEngine();

/* @INFO: init/shutdown are async; run them one at a time so a quick logout->login (or React StrictMode's
   mount->unmount->mount) can never interleave a shutdown with a half-finished init */
let lifecycle: Promise<unknown> = Promise.resolve();
const serial = <T>(task: () => Promise<T>): Promise<T> => {
  const run = lifecycle.then(task, task);
  lifecycle = run.catch(() => undefined);
  return run;
};

/** Everything the UI thread may call (methods are bound so Comlink can invoke them) */
const api = {
  init: (config: RealtimeInitConfig, emit: EmitFn) => serial(() => engine.init(config, emit)),
  shutdown: () => serial(() => engine.shutdown()),
  onPeerChannelOpen: (peerId: string) => engine.onPeerChannelOpen(peerId),
  onPeerChannelClosed: (peerId: string) => engine.onPeerChannelClosed(peerId),
  onPeerData: (peerId: string, bytes: Uint8Array) => engine.onPeerData(peerId, bytes),
  sendRtcSignal: (to: string, payload: RtcSignalPayload) => engine.sendRtcSignal(to, payload),
  follow: (target: UserSummary) => engine.follow(target),
  unfollow: (targetUserId: string) => engine.unfollow(targetUserId),
  react: (post: PostRef, kind: ReactionKind, on: boolean) => engine.react(post, kind, on),
  notifyMentions: (recipientIds: string[], post: PostRef) => engine.notifyMentions(recipientIds, post),
  notifyReply: (parentAuthorId: string, reply: PostRef) => engine.notifyReply(parentAuthorId, reply),
  markNotificationsRead: () => engine.markNotificationsRead(),
  openDirectChannel: (other: UserSummary) => engine.openDirectChannel(other),
  sendDirectMessage: (channelId: string, content: string) => engine.sendDirectMessage(channelId, content),
  markChannelRead: (channelId: string) => engine.markChannelRead(channelId),
  subscribe: (key: RealtimeKey, callback: (value: unknown) => void) => engine.subscribe(key, callback),
  unsubscribe: (id: number) => engine.unsubscribe(id),
  meshStatus: () => engine.meshStatus(),
};

export type SyncWorkerApi = typeof api;

Comlink.expose(api);

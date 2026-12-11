import * as Y from 'yjs';

import { ORSet } from './ORSet';
import { PNCounter } from './PNCounter';

import type {
  ActivityNotification,
  DirectMessage,
  DirectMessageChannel,
  ReactionKind,
  ReactionSummary,
  UserSummary,
} from '@/shared/types/domain';
import type { BadgesValue, FollowersValue, NotificationsValue, PostRef } from '../types';

/**
 * @INFO: Names of the shared types inside the PUBLIC doc (gossiped to every peer).
 * Only low-sensitivity social signals live here; direct-message CONTENT lives in per-channel docs
 * that are synced with the conversation's participants only (see `DirectMessageDoc`).
 */
const Keys = {
  followerSet: (userId: string) => `set:followers:${userId}`,
  followerCount: (userId: string) => `pn:followers:${userId}`,
  reactorSet: (postId: string, kind: ReactionKind) => `set:reactors:${postId}:${kind}`,
  reactionCount: (postId: string, kind: ReactionKind) => `pn:reactions:${postId}:${kind}`,
  notifications: (userId: string) => `set:notifications:${userId}`,
  notificationsRead: (userId: string) => `set:notifications-read:${userId}`,
  unreadMentions: (userId: string) => `pn:mentions-unread:${userId}`,
  unreadMessages: (userId: string) => `pn:dm-unread:${userId}`,
  dmChannels: (userId: string) => `set:dm-channels:${userId}`,
};

const MAX_NOTIFICATIONS_SHOWN = 100;

const newNotificationId = () => `${Date.now().toString(36)}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`;

/** Deterministic id for a 1:1 conversation, so both sides open the same doc */
export const directChannelId = (userA: string, userB: string) => `dm.${[userA, userB].sort().join('.')}`;

export const isParticipantOf = (channelId: string, userId: string) =>
  channelId.startsWith('dm.') && channelId.slice(3).split('.').includes(userId);

export class SocialDoc {
  constructor(readonly doc: Y.Doc, private readonly replicaId: string) {}

  private set<T>(name: string) {
    return ORSet.in<T>(this.doc, name, this.replicaId);
  }

  private counter(name: string) {
    return PNCounter.in(this.doc, name, this.replicaId);
  }

  private notify(recipientId: string, notification: Omit<ActivityNotification, 'id' | 'recipientId' | 'createdAt'>) {
    if (notification.actor.id === recipientId) {
      return; /* never notify people about their own actions */
    }
    const id = newNotificationId();
    this.set<ActivityNotification>(Keys.notifications(recipientId)).add(id, {
      ...notification,
      id,
      recipientId,
      createdAt: new Date().toISOString(),
    });
  }

  /* ---------------- follows ---------------- */

  follow(follower: UserSummary, targetUserId: string): boolean {
    const followers = this.set<UserSummary>(Keys.followerSet(targetUserId));
    if (followers.has(follower.id)) {
      return false;
    }

    this.doc.transact(() => {
      followers.add(follower.id, follower);
      this.counter(Keys.followerCount(targetUserId)).increment();
      this.notify(targetUserId, { kind: 'follow', actor: follower, subjectId: null, preview: null });
    });
    return true;
  }

  unfollow(followerId: string, targetUserId: string): boolean {
    const followers = this.set<UserSummary>(Keys.followerSet(targetUserId));
    if (!followers.has(followerId)) {
      return false;
    }

    this.doc.transact(() => {
      followers.remove(followerId);
      this.counter(Keys.followerCount(targetUserId)).decrement();
    });
    return true;
  }

  followers(targetUserId: string, viewerId: string): FollowersValue {
    return {
      count: Math.max(0, this.counter(Keys.followerCount(targetUserId)).value()),
      followedByMe: this.set<UserSummary>(Keys.followerSet(targetUserId)).has(viewerId),
    };
  }

  /* ---------------- reactions ---------------- */

  react(post: PostRef, kind: ReactionKind, actor: UserSummary, on: boolean): boolean {
    const reactors = this.set<string>(Keys.reactorSet(post.id, kind));
    const alreadyOn = reactors.has(actor.id);

    if (on === alreadyOn) {
      return false;
    }

    this.doc.transact(() => {
      const count = this.counter(Keys.reactionCount(post.id, kind));
      if (on) {
        reactors.add(actor.id, actor.id);
        count.increment();
        this.notify(post.authorId, { kind: 'reaction', actor, subjectId: post.id, preview: post.preview });
      } else {
        reactors.remove(actor.id);
        count.decrement();
      }
    });
    return true;
  }

  reactions(postId: string, kind: ReactionKind, viewerId: string): ReactionSummary & { known: boolean } {
    const countMap = this.doc.getMap<number>(Keys.reactionCount(postId, kind));
    return {
      count: Math.max(0, this.counter(Keys.reactionCount(postId, kind)).value()),
      reactedByMe: this.set<string>(Keys.reactorSet(postId, kind)).has(viewerId),
      /* @INFO: false until some peer has reacted - the UI then falls back to the server's count */
      known: countMap.size > 0,
    };
  }

  /* ---------------- mentions / replies ---------------- */

  mention(recipientIds: string[], post: PostRef, actor: UserSummary) {
    this.doc.transact(() => {
      recipientIds.forEach((recipientId) => {
        if (recipientId === actor.id) return;
        this.notify(recipientId, { kind: 'mention', actor, subjectId: post.id, preview: post.preview });
        this.counter(Keys.unreadMentions(recipientId)).increment();
      });
    });
  }

  reply(parentAuthorId: string, reply: PostRef, actor: UserSummary) {
    this.notify(parentAuthorId, { kind: 'reply', actor, subjectId: reply.id, preview: reply.preview });
  }

  /* ---------------- notifications & badges ---------------- */

  notifications(userId: string): NotificationsValue {
    const items = this.set<ActivityNotification>(Keys.notifications(userId))
      .values()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, MAX_NOTIFICATIONS_SHOWN);
    const readIds = this.set<string>(Keys.notificationsRead(userId)).keys();
    return { items, readIds };
  }

  markNotificationsRead(userId: string) {
    const read = this.set<string>(Keys.notificationsRead(userId));
    this.doc.transact(() => {
      this.set<ActivityNotification>(Keys.notifications(userId)).keys().forEach((id) => {
        if (!read.has(id)) read.add(id, id);
      });
      this.counter(Keys.unreadMentions(userId)).settleAt(0);
    });
  }

  badges(userId: string): BadgesValue {
    const readIds = new Set(this.set<string>(Keys.notificationsRead(userId)).keys());
    const unreadNotifications = this.set<ActivityNotification>(Keys.notifications(userId))
      .keys()
      .filter((id) => !readIds.has(id)).length;

    return {
      unreadNotifications,
      unreadMentions: Math.max(0, this.counter(Keys.unreadMentions(userId)).value()),
      unreadMessages: Math.max(0, this.counter(Keys.unreadMessages(userId)).value()),
    };
  }

  /* ---------------- direct-message index (metadata only, no content) ---------------- */

  registerDirectChannel(channel: DirectMessageChannel) {
    this.doc.transact(() => {
      channel.participantIds.forEach((userId) => {
        const channels = this.set<DirectMessageChannel>(Keys.dmChannels(userId));
        if (!channels.has(channel.id)) {
          channels.add(channel.id, channel);
        }
      });
    });
  }

  directChannels(userId: string): DirectMessageChannel[] {
    return this.set<DirectMessageChannel>(Keys.dmChannels(userId)).values();
  }

  bumpUnreadMessages(recipientIds: string[], sender: UserSummary, channelId: string, preview: string) {
    this.doc.transact(() => {
      recipientIds.forEach((recipientId) => {
        if (recipientId === sender.id) return;
        this.counter(Keys.unreadMessages(recipientId)).increment();
        this.notify(recipientId, { kind: 'direct-message', actor: sender, subjectId: channelId, preview });
      });
    });
  }

  clearUnreadMessages(userId: string, by: number) {
    const counter = this.counter(Keys.unreadMessages(userId));
    counter.decrement(Math.min(by, Math.max(0, counter.value())));
  }
}

/**
 * @INFO: One conversation (synced only between the participants' peers).
 * Messages are an append-only Y.Array, so concurrent sends interleave deterministically on every peer.
 */
export class DirectMessageDoc {
  constructor(readonly doc: Y.Doc, private readonly replicaId: string) {}

  private get messages() {
    return this.doc.getArray<DirectMessage>('messages');
  }

  private get lastRead() {
    return this.doc.getMap<number>('last-read');
  }

  append(message: DirectMessage) {
    this.messages.push([message]);
  }

  list(): DirectMessage[] {
    return this.messages.toArray().slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  /** How many messages from others arrived after this user's last read mark; then moves the mark */
  markRead(userId: string): number {
    /* @INFO: the newest mark from any of this user's sessions/devices */
    const lastRead = Math.max(0, ...this.allReadMarks(userId));
    const all = this.list();
    const unread = all.filter((message) => message.authorId !== userId && Date.parse(message.createdAt) > lastRead).length;
    this.lastRead.set(`${userId}:${this.replicaId}`, Date.now());
    return unread;
  }

  private allReadMarks(userId: string): number[] {
    const marks: number[] = [];
    this.lastRead.forEach((value, key) => {
      if (key.startsWith(`${userId}:`)) marks.push(value);
    });
    return marks;
  }
}

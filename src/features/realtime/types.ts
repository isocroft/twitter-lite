import type {
  ActivityNotification,
  DirectMessage,
  DirectMessageChannel,
  MeshStatus,
  ReactionKind,
  ReactionSummary,
  UserSummary,
} from '@/shared/types/domain';

/** What a component can subscribe to in the realtime (CRDT) layer */
export type RealtimeKey =
  | { type: 'followers'; userId: string }
  | { type: 'reactions'; postId: string; kind: ReactionKind }
  | { type: 'notifications' }
  | { type: 'badges' }
  | { type: 'dm-channels' }
  | { type: 'dm-messages'; channelId: string }
  | { type: 'mesh' };

export type FollowersValue = { count: number; followedByMe: boolean };

export type BadgesValue = { unreadNotifications: number; unreadMentions: number; unreadMessages: number };

export type NotificationsValue = { items: ActivityNotification[]; readIds: string[] };

export type RealtimeValue<K extends RealtimeKey> =
  K extends { type: 'followers' } ? FollowersValue :
  K extends { type: 'reactions' } ? ReactionSummary :
  K extends { type: 'notifications' } ? NotificationsValue :
  K extends { type: 'badges' } ? BadgesValue :
  K extends { type: 'dm-channels' } ? DirectMessageChannel[] :
  K extends { type: 'dm-messages' } ? DirectMessage[] :
  K extends { type: 'mesh' } ? MeshStatus :
  never;

export type RealtimeInitConfig = {
  user: UserSummary;
  /** stable per browser (localStorage), used to tell devices apart */
  deviceId: string;
  /** '' -> BroadcastChannel signaling (same browser only) */
  signalingUrl: string;
  /** '' -> no backend upstream (leader just coordinates) */
  upstreamUrl: string;
};

/** Messages exchanged over the signaling channel (JSON) */
export type SignalMessage =
  | { type: 'presence'; from: string; userId: string; handle: string; sharesWith: string[] }
  | { type: 'bye'; from: string }
  | { type: 'rtc'; from: string; to: string; payload: RtcSignalPayload };

export type RtcSignalPayload =
  | { kind: 'description'; description: RTCSessionDescriptionInit }
  | { kind: 'candidate'; candidate: RTCIceCandidateInit };

/** Worker -> main thread instructions (the main thread owns RTCPeerConnection/RTCDataChannel) */
export type WorkerToMainEvent =
  | { type: 'connect-peer'; peerId: string; initiator: boolean }
  | { type: 'disconnect-peer'; peerId: string }
  | { type: 'rtc-signal'; from: string; payload: RtcSignalPayload }
  | { type: 'send'; peerId: string; bytes: Uint8Array };

export type PostRef = { id: string; authorId: string; preview: string | null };

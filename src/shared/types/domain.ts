/**
 * @INFO: DOMAIN types used by the UI, hooks and workers.
 * They deliberately don't mirror the SQL schema (camelCase, no join-table details, opaque string ids).
 */

/** Opaque id (a ULID encoded as base64url by the backend). Never parse it in the UI. */
export type EntityId = string;

export type UserSummary = {
  id: EntityId;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
};

export type UserProfile = UserSummary & {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string | null;
  createdAt: string;
};

export type Post = {
  id: EntityId;
  slug: string;
  content: string | null;
  authorId: EntityId;
  author: UserSummary | null;
  parentId: EntityId | null;
  repostOfId: EntityId | null;
  quoteOfId: EntityId | null;
  communityId: EntityId | null;
  hasReplies: boolean;
  /** Last value the server knew about; live counts come from the CRDT layer */
  serverReactionCount: number;
  createdAt: string;
};

export type CommunityAccess = 'open' | 'invite-only';

export type Community = {
  id: EntityId;
  name: string;
  access: CommunityAccess;
  ownerId: EntityId;
  parentId: EntityId | null;
  isPinned: boolean;
  memberIds: EntityId[];
  createdAt: string;
};

export type Trend = {
  id: EntityId;
  label: string;
  isHashTag: boolean;
  postCount: number;
  isTrending: boolean;
};

/* ------------------------------------------------------------------ */
/* Realtime (CRDT) view models                                         */
/* ------------------------------------------------------------------ */

export type ReactionKind = 'fav' | 'clap' | 'support' | 'sad' | 'upvote' | 'downvote';

export type NotificationKind = 'follow' | 'mention' | 'reaction' | 'reply' | 'direct-message';

export type ActivityNotification = {
  id: string;
  kind: NotificationKind;
  recipientId: EntityId;
  actor: UserSummary;
  /** post id for mention/reaction/reply, channel id for direct-message */
  subjectId: EntityId | null;
  preview: string | null;
  createdAt: string;
};

export type DirectMessage = {
  id: string;
  channelId: string;
  authorId: EntityId;
  content: string;
  createdAt: string;
};

export type DirectMessageChannel = {
  id: string;
  participantIds: EntityId[];
  participants: UserSummary[];
  createdAt: string;
};

export type ReactionSummary = {
  count: number;
  reactedByMe: boolean;
  /** false until some peer has reacted; the UI then shows the server's count instead */
  known: boolean;
};

export type MeshStatus = {
  selfPeerId: string;
  leaderPeerId: string | null;
  isLeader: boolean;
  connectedPeerIds: string[];
  knownPeerCount: number;
  signaling: 'broadcast-channel' | 'websocket';
};

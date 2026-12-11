import type { Community, Post, Trend, UserSummary } from '@/shared/types/domain';
import type { TCommunity, TPost, TUser } from '@/shared/types/models';

/** A post as shown in a feed, with the post it reposts/quotes resolved */
export type FeedPost = Post & { repostOf: Post | null; quoteOf: Post | null };

/**
 * @INFO: Every read the UI can make, as plain serialisable descriptors (they cross the worker boundary).
 * Sources (local IndexedDB, Zero) translate them into their own query language.
 */
export type LiveQuery =
  | { name: 'timeline'; limit: number }
  | { name: 'post'; handle: string; slug: string }
  | { name: 'replies'; postId: string }
  | { name: 'userPosts'; userId: string; limit: number }
  | { name: 'communities' }
  | { name: 'community'; id: string }
  | { name: 'communityPosts'; communityId: string; limit: number }
  | { name: 'trends'; limit: number }
  | { name: 'userByHandle'; handle: string }
  | { name: 'usersByHandles'; handles: string[] }
  | { name: 'suggestedUsers'; excludeIds: string[]; limit: number }
  | { name: 'searchUsers'; prefix: string; limit: number };

export type LiveQueryResult<Q extends LiveQuery> =
  Q extends { name: 'timeline' | 'replies' | 'userPosts' | 'communityPosts' } ? FeedPost[] :
  Q extends { name: 'post' } ? FeedPost | null :
  Q extends { name: 'communities' } ? Community[] :
  Q extends { name: 'community' } ? Community | null :
  Q extends { name: 'trends' } ? Trend[] :
  Q extends { name: 'userByHandle' } ? UserSummary | null :
  Q extends { name: 'usersByHandles' | 'suggestedUsers' | 'searchUsers' } ? UserSummary[] :
  never;

/** Local writes the app makes over HTTP, fed to the read side so it reflects them immediately */
export type LocalChange =
  | { type: 'post'; post: TPost }
  | { type: 'user'; user: TUser }
  | { type: 'community'; community: TCommunity }
  | { type: 'community-member'; communityId: string; userId: string };

export interface LiveQuerySource {
  readonly kind: 'local' | 'zero';
  subscribe(query: LiveQuery, onResult: (result: unknown) => void): () => void;
  run(query: LiveQuery): Promise<unknown>;
  /** Local source applies it; Zero ignores it (the server syncs the change back) */
  ingest(change: LocalChange): Promise<void>;
  close(): void;
}

export type LiveQueryInitConfig = {
  userId: string;
  authToken: string | null;
  zeroCacheUrl: string;
};

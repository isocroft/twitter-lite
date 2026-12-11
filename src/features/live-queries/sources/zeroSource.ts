/**
 * @INFO: Zero live-query source (reads over Zero's WebSocket to zero-cache, cached in IndexedDB by Zero).
 * Only this file and `zeroSchema.ts` know Zero's API; the rest of the app sees `LiveQuerySource`.
 *
 * Zero's client API has moved between releases (`server` -> `cacheURL`, `z.query` -> `createBuilder()`,
 * `query.materialize()` -> `z.materialize(query)`), so the calls below go through a small compatibility layer.
 */
import * as ZeroModule from '@rocicorp/zero';

import { zeroSchema } from './zeroSchema';
import { toCommunity, toPost, toTrend, toUserSummary } from '@/shared/api/mappers';

import type { FeedPost, LiveQuery, LiveQuerySource } from '../types';
import type { Community } from '@/shared/types/domain';
import type { TCommunity, TPost, TTrendTag, TUser } from '@/shared/types/models';

/* ------------------------------------------------------------------ */
/* Zero rows -> wire types -> domain (one mapping path for the whole app) */
/* ------------------------------------------------------------------ */

type Row = Record<string, unknown>;

const iso = (value: unknown) => new Date(Number(value ?? 0)).toISOString();
const str = (value: unknown) => (value === null || value === undefined ? null : String(value));

const userRowToWire = (row: Row): TUser => ({
  id: String(row.id),
  first_name: String(row.firstName ?? ''),
  last_name: String(row.lastName ?? ''),
  handle: String(row.handle ?? ''),
  email: '',
  phone_number: null,
  profile_avatar_url: str(row.avatarUrl),
  created_at: iso(row.createdAt),
  updated_at: iso(row.createdAt),
});

const postRowToWire = (row: Row): TPost => ({
  id: String(row.id),
  slug_id: String(row.slug),
  content: str(row.content),
  parent_id: str(row.parentId),
  author_id: String(row.authorId),
  repost_id: str(row.repostOfId),
  channel_id: str(row.communityId),
  quote_id: str(row.quoteOfId),
  has_reply: Boolean(row.hasReply),
  reaction_count_up: Number(row.reactionCountUp ?? 0),
  reaction_count_down: Number(row.reactionCountDown ?? 0),
  created_at: iso(row.createdAt),
  updated_at: iso(row.updatedAt),
  author: row.author ? userRowToWire(row.author as Row) : undefined,
});

const toFeedPost = (row: Row): FeedPost => ({
  ...toPost(postRowToWire(row)),
  repostOf: row.repostOf ? toPost(postRowToWire(row.repostOf as Row)) : null,
  quoteOf: row.quoteOf ? toPost(postRowToWire(row.quoteOf as Row)) : null,
});

const communityRowToWire = (row: Row): TCommunity => ({
  id: String(row.id),
  topic: String(row.topic),
  parent_id: str(row.parentId),
  creator_id: String(row.creatorId),
  messages_has_single_receipient: row.accessType === 'follow-only' ? 1 : 0,
  access_type: row.accessType as TCommunity['access_type'],
  is_pinned: Boolean(row.isPinned),
  created_at: iso(row.createdAt),
  member_ids: Array.isArray(row.members) ? (row.members as Row[]).map((member) => String(member.userId)) : [],
});

const trendRowToWire = (row: Row): TTrendTag => ({
  id: String(row.id),
  tag_value: String(row.tagValue),
  tag_type: row.tagType as TTrendTag['tag_type'],
  is_hash_tag: Boolean(row.isHashTag),
  tweet_count: Number(row.tweetCount ?? 0),
  is_trending: Boolean(row.isTrending),
});

/* ------------------------------------------------------------------ */
/* compatibility layer over the Zero client                            */
/* ------------------------------------------------------------------ */

type ZeroQuery = {
  where: (...args: unknown[]) => ZeroQuery;
  orderBy: (field: string, direction: 'asc' | 'desc') => ZeroQuery;
  limit: (count: number) => ZeroQuery;
  related: (name: string, sub?: (query: ZeroQuery) => ZeroQuery) => ZeroQuery;
  one: () => ZeroQuery;
  materialize?: () => ZeroView;
};

type ZeroView = {
  data: unknown;
  addListener: (listener: (data: unknown) => void) => () => void;
  destroy: () => void;
};

type ZeroClient = {
  materialize?: (query: ZeroQuery) => ZeroView;
  run?: (query: ZeroQuery) => Promise<unknown>;
  query?: Record<string, ZeroQuery>;
  close: () => Promise<void> | void;
  context?: unknown;
};

const Zero = (ZeroModule as unknown as { Zero: new (options: Record<string, unknown>) => ZeroClient }).Zero;
const createBuilder = (ZeroModule as unknown as { createBuilder?: (...args: unknown[]) => Record<string, ZeroQuery> }).createBuilder;

export class ZeroLiveQuerySource implements LiveQuerySource {
  readonly kind = 'zero' as const;
  private readonly z: ZeroClient;
  private readonly tables: Record<string, ZeroQuery>;

  constructor(options: { cacheUrl: string; userId: string; authToken: string | null }) {
    this.z = new Zero({
      schema: zeroSchema,
      userID: options.userId,
      auth: options.authToken ?? undefined,
      cacheURL: options.cacheUrl,
      server: options.cacheUrl,
      kvStore: 'idb',
    });

    this.tables = createBuilder
      ? (createBuilder.length >= 2 ? createBuilder(this.z.context, zeroSchema) : createBuilder(zeroSchema))
      : (this.z.query ?? {});
  }

  private withPostRelations(query: ZeroQuery) {
    return query
      .related('author')
      .related('repostOf', (sub) => sub.related('author'))
      .related('quoteOf', (sub) => sub.related('author'));
  }

  /** Descriptor -> ZQL query + a function turning the raw rows into the domain result */
  private build(query: LiveQuery): { zql: ZeroQuery; map: (data: unknown) => unknown } {
    const posts = this.tables.post;
    const rows = (data: unknown) => (Array.isArray(data) ? (data as Row[]) : []);
    const feed = (data: unknown) => rows(data).map(toFeedPost);

    switch (query.name) {
    case 'timeline':
      return {
        zql: this.withPostRelations(posts.where('parentId', 'IS', null).where('communityId', 'IS', null)
          .orderBy('createdAt', 'desc').limit(query.limit)),
        map: feed,
      };
    case 'post':
      return {
        zql: this.withPostRelations(posts.where('slug', query.slug)).one(),
        map: (data) => (data ? toFeedPost(data as Row) : null),
      };
    case 'replies':
      return { zql: this.withPostRelations(posts.where('parentId', query.postId).orderBy('createdAt', 'asc')), map: feed };
    case 'userPosts':
      return {
        zql: this.withPostRelations(posts.where('authorId', query.userId).orderBy('createdAt', 'desc').limit(query.limit)),
        map: feed,
      };
    case 'communityPosts':
      return {
        zql: this.withPostRelations(posts.where('communityId', query.communityId).where('parentId', 'IS', null)
          .orderBy('createdAt', 'desc').limit(query.limit)),
        map: feed,
      };
    case 'communities':
      return {
        zql: this.tables.community.where('accessType', '!=', 'follow-only').related('members').orderBy('isPinned', 'desc'),
        map: (data) => rows(data).map((row) => toCommunity(communityRowToWire(row))).filter((item): item is Community => item !== null),
      };
    case 'community':
      return {
        zql: this.tables.community.where('id', query.id).related('members').one(),
        map: (data) => (data ? toCommunity(communityRowToWire(data as Row)) : null),
      };
    case 'trends':
      return {
        zql: this.tables.trend.orderBy('tweetCount', 'desc').limit(query.limit),
        map: (data) => rows(data).map((row) => toTrend(trendRowToWire(row))),
      };
    case 'userByHandle':
      return {
        zql: this.tables.user.where('handle', query.handle).one(),
        map: (data) => (data ? toUserSummary(userRowToWire(data as Row)) : null),
      };
    case 'usersByHandles':
      return {
        zql: this.tables.user.where('handle', 'IN', query.handles),
        map: (data) => rows(data).map((row) => toUserSummary(userRowToWire(row))),
      };
    case 'suggestedUsers':
      return {
        zql: this.tables.user.where('id', 'NOT IN', query.excludeIds).limit(query.limit),
        map: (data) => rows(data).map((row) => toUserSummary(userRowToWire(row))),
      };
    case 'searchUsers':
      return {
        zql: this.tables.user.where('handle', 'ILIKE', `${query.prefix.replace(/^@/, '')}%`).limit(query.limit),
        map: (data) => rows(data).map((row) => toUserSummary(userRowToWire(row))),
      };
    }
  }

  private materialize(zql: ZeroQuery): ZeroView {
    if (typeof this.z.materialize === 'function') {
      return this.z.materialize(zql);
    }
    return zql.materialize!();
  }

  subscribe(query: LiveQuery, onResult: (result: unknown) => void): () => void {
    const { zql, map } = this.build(query);
    const view = this.materialize(zql);
    onResult(map(view.data));
    const removeListener = view.addListener((data) => onResult(map(data)));
    return () => {
      removeListener();
      view.destroy();
    };
  }

  async run(query: LiveQuery): Promise<unknown> {
    const { zql, map } = this.build(query);
    if (typeof this.z.run === 'function') {
      return map(await this.z.run(zql));
    }
    const view = this.materialize(zql);
    const data = view.data;
    view.destroy();
    return map(data);
  }

  async ingest(): Promise<void> {
    /* @INFO: nothing to do - the write went to the backend over HTTP, and zero-cache syncs the change back */
  }

  close() {
    void this.z.close();
  }
}

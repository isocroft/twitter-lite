/**
 * @INFO: Local live-query source (used when no Zero cache URL is configured).
 * Tables live in IndexedDB (seeded from the mock data), queries are evaluated in memory, and every change
 * re-runs the open queries. A BroadcastChannel tells the other tabs' workers to reload.
 */
import { readTable, writeTable } from './localDb';
import { SEED_COMMUNITIES, SEED_POSTS, SEED_TRENDS, SEED_USERS } from '@/shared/api/mock/seedData';
import { toCommunity, toPost, toTrend, toUserSummary } from '@/shared/api/mappers';

import type { FeedPost, LiveQuery, LiveQuerySource, LocalChange } from '../types';
import type { TCommunity, TPost, TTrendTag, TUser } from '@/shared/types/models';
import type { Community, UserSummary } from '@/shared/types/domain';

type Tables = { users: TUser[]; posts: TPost[]; communities: TCommunity[]; trends: TTrendTag[] };

const SEED_VERSION_KEY = 'meta';
const SEED_VERSION = 1;

export class LocalLiveQuerySource implements LiveQuerySource {
  readonly kind = 'local' as const;
  private tables: Tables = { users: [], posts: [], communities: [], trends: [] };
  private readonly ready: Promise<void>;
  private readonly listeners = new Set<() => void>();
  private readonly channel = new BroadcastChannel('twitter-lite:live-queries');

  constructor() {
    this.ready = this.load();
    this.channel.onmessage = () => {
      void this.reload();
    };
  }

  private async load() {
    try {
      const meta = await readTable<number>(SEED_VERSION_KEY);
      if (!meta || meta[0] !== SEED_VERSION) {
        this.tables = {
          users: [...SEED_USERS],
          posts: [...SEED_POSTS],
          communities: [...SEED_COMMUNITIES],
          trends: [...SEED_TRENDS],
        };
        await Promise.all([
          writeTable('users', this.tables.users),
          writeTable('posts', this.tables.posts),
          writeTable('communities', this.tables.communities),
          writeTable('trends', this.tables.trends),
          writeTable(SEED_VERSION_KEY, [SEED_VERSION]),
        ]);
        return;
      }
      await this.reload(false);
    } catch (error) {
      /* @HINT: IndexedDB blocked (private mode) - run in memory from the seed */
      console.warn('live queries: IndexedDB unavailable, using in-memory data', error);
      this.tables = { users: [...SEED_USERS], posts: [...SEED_POSTS], communities: [...SEED_COMMUNITIES], trends: [...SEED_TRENDS] };
    }
  }

  private async reload(notify = true) {
    const [users, posts, communities, trends] = await Promise.all([
      readTable<TUser>('users'),
      readTable<TPost>('posts'),
      readTable<TCommunity>('communities'),
      readTable<TTrendTag>('trends'),
    ]);
    this.tables = { users: users ?? [], posts: posts ?? [], communities: communities ?? [], trends: trends ?? [] };
    if (notify) {
      this.listeners.forEach((listener) => listener());
    }
  }

  private async persist(...names: Array<keyof Tables>) {
    await Promise.all(names.map((name) => writeTable<unknown>(name, this.tables[name] as unknown[])));
    this.listeners.forEach((listener) => listener());
    this.channel.postMessage({ changed: names });
  }

  /* ------------------------------------------------------------ */

  subscribe(query: LiveQuery, onResult: (result: unknown) => void): () => void {
    let lastJson = '';
    let active = true;

    const evaluate = () => {
      if (!active) return;
      const result = this.evaluate(query);
      const json = JSON.stringify(result);
      if (json !== lastJson) {
        lastJson = json;
        onResult(result);
      }
    };

    this.ready.then(evaluate);
    this.listeners.add(evaluate);
    return () => {
      active = false;
      this.listeners.delete(evaluate);
    };
  }

  async run(query: LiveQuery): Promise<unknown> {
    await this.ready;
    return this.evaluate(query);
  }

  async ingest(change: LocalChange): Promise<void> {
    await this.ready;

    switch (change.type) {
    case 'post': {
      const { post } = change;
      this.tables.posts = [post, ...this.tables.posts.filter((existing) => existing.id !== post.id)];
      if (post.parent_id) {
        this.tables.posts = this.tables.posts.map((existing) => (
          existing.id === post.parent_id ? { ...existing, has_reply: 1 } : existing
        ));
      }
      this.bumpTrends(post.content);
      await this.persist('posts', 'trends');
      break;
    }
    case 'user':
      this.tables.users = [change.user, ...this.tables.users.filter((user) => user.id !== change.user.id)];
      await this.persist('users');
      break;
    case 'community':
      this.tables.communities = [change.community, ...this.tables.communities.filter((item) => item.id !== change.community.id)];
      await this.persist('communities');
      break;
    case 'community-member':
      this.tables.communities = this.tables.communities.map((item) => (
        item.id === change.communityId && !(item.member_ids ?? []).includes(change.userId)
          ? { ...item, member_ids: [...(item.member_ids ?? []), change.userId] }
          : item
      ));
      await this.persist('communities');
      break;
    }
  }

  close() {
    this.listeners.clear();
    this.channel.close();
  }

  /* ------------------------------------------------------------ */

  /** Very small stand-in for the backend's trend analysis: counts hashtags */
  private bumpTrends(content: string | null) {
    const tags = new Set((content ?? '').match(/#\w+/g) ?? []);
    tags.forEach((tag) => {
      const existing = this.tables.trends.find((trend) => trend.tag_value.toLowerCase() === tag.toLowerCase());
      if (existing) {
        existing.tweet_count += 1;
        existing.is_trending = existing.tweet_count >= 2 ? 1 : existing.is_trending;
      } else {
        this.tables.trends.push({
          id: `local-${tag.toLowerCase()}`, tag_type: 'word', is_hash_tag: 1, tag_value: tag, tweet_count: 1, is_trending: 0,
        });
      }
    });
  }

  private feed(posts: TPost[]): FeedPost[] {
    const byId = new Map(this.tables.posts.map((post) => [post.id, post]));
    const authors = new Map(this.tables.users.map((user) => [user.id, user]));

    const resolve = (post: TPost) => {
      const domain = toPost(post);
      if (!domain.author && authors.has(post.author_id)) {
        domain.author = toUserSummary(authors.get(post.author_id)!);
      }
      return domain;
    };

    return posts.map((post) => {
      const repost = post.repost_id ? byId.get(post.repost_id) : undefined;
      const quote = post.quote_id ? byId.get(post.quote_id) : undefined;
      return { ...resolve(post), repostOf: repost ? resolve(repost) : null, quoteOf: quote ? resolve(quote) : null };
    });
  }

  private newestFirst(posts: TPost[]) {
    return [...posts].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  private userSummaries(users: TUser[]): UserSummary[] {
    return users.map(toUserSummary);
  }

  private evaluate(query: LiveQuery): unknown {
    const { posts, users, communities, trends } = this.tables;

    switch (query.name) {
    case 'timeline':
      return this.feed(this.newestFirst(posts.filter((post) => !post.parent_id && !post.channel_id)).slice(0, query.limit));
    case 'post': {
      const author = users.find((user) => user.handle.toLowerCase() === query.handle.toLowerCase());
      const post = posts.find((candidate) => candidate.slug_id === query.slug && (!author || candidate.author_id === author.id));
      return post ? this.feed([post])[0] : null;
    }
    case 'replies':
      return this.feed([...posts.filter((post) => post.parent_id === query.postId)]
        .sort((a, b) => a.created_at.localeCompare(b.created_at)));
    case 'userPosts':
      return this.feed(this.newestFirst(posts.filter((post) => post.author_id === query.userId)).slice(0, query.limit));
    case 'communities':
      return communities.map(toCommunity).filter((item): item is Community => item !== null)
        .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.name.localeCompare(b.name));
    case 'community': {
      const community = communities.find((item) => item.id === query.id);
      return community ? toCommunity(community) : null;
    }
    case 'communityPosts':
      return this.feed(this.newestFirst(posts.filter((post) => post.channel_id === query.communityId && !post.parent_id))
        .slice(0, query.limit));
    case 'trends':
      return [...trends].sort((a, b) => b.tweet_count - a.tweet_count).slice(0, query.limit).map(toTrend);
    case 'userByHandle': {
      const user = users.find((candidate) => candidate.handle.toLowerCase() === query.handle.toLowerCase());
      return user ? toUserSummary(user) : null;
    }
    case 'usersByHandles': {
      const wanted = new Set(query.handles.map((handle) => handle.toLowerCase()));
      return this.userSummaries(users.filter((user) => wanted.has(user.handle.toLowerCase())));
    }
    case 'suggestedUsers': {
      const excluded = new Set(query.excludeIds);
      return this.userSummaries(users.filter((user) => !excluded.has(user.id)).slice(0, query.limit));
    }
    case 'searchUsers': {
      const prefix = query.prefix.toLowerCase().replace(/^@/, '');
      if (!prefix) return [];
      return this.userSummaries(users.filter((user) => (
        user.handle.toLowerCase().startsWith(prefix)
        || `${user.first_name} ${user.last_name}`.toLowerCase().includes(prefix)
      )).slice(0, query.limit));
    }
    }
  }
}

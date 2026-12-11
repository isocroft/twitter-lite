import { asBoolean } from '../lib/typing';

/**
 * @INFO: The ONLY place that knows the wire/database shape. Everything else uses domain types.
 * When the API or schema changes, update these functions (and `models.ts`), not the UI.
 */
import type { TCommunity, TPost, TPostAuthor, TTrendTag, TUser } from '../types/models';
import type { Community, Post, Trend, UserProfile, UserSummary } from '../types/domain';

export function toUserSummary(user: TPostAuthor | TUser): UserSummary {
  const displayName = `${user.first_name} ${user.last_name}`.trim() || user.handle;
  return {
    id: user.id,
    handle: user.handle,
    displayName,
    avatarUrl: user.profile_avatar_url ?? null,
  };
}

export function toUserProfile(user: TUser): UserProfile {
  return {
    ...toUserSummary(user),
    firstName: user.first_name,
    lastName: user.last_name,
    email: user.email,
    phoneNumber: user.phone_number ?? null,
    createdAt: user.created_at,
  };
}

export function toPost(post: TPost): Post {
  return {
    id: post.id,
    slug: post.slug_id,
    content: post.content,
    authorId: post.author_id,
    author: post.author ? toUserSummary(post.author) : null,
    parentId: post.parent_id,
    repostOfId: post.repost_id,
    quoteOfId: post.quote_id,
    communityId: post.channel_id,
    hasReplies: asBoolean(post.has_reply),
    serverReactionCount: Math.max(0, (post.reaction_count_up ?? 0) - (post.reaction_count_down ?? 0)),
    createdAt: post.created_at,
  };
}

export function toCommunity(channel: TCommunity): Community | null {
  /* @INFO: 'follow-only' channels are direct-message conversations, not communities */
  if (channel.access_type === 'follow-only') {
    return null;
  }

  return {
    id: channel.id,
    name: channel.topic,
    access: channel.access_type,
    ownerId: channel.creator_id,
    parentId: channel.parent_id,
    isPinned: asBoolean(channel.is_pinned),
    memberIds: channel.member_ids ?? [],
    createdAt: channel.created_at,
  };
}

export function toTrend(tag: TTrendTag): Trend {
  return {
    id: tag.id,
    label: tag.tag_value,
    isHashTag: asBoolean(tag.is_hash_tag),
    postCount: tag.tweet_count,
    isTrending: asBoolean(tag.is_trending),
  };
}

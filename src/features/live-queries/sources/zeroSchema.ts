/**
 * @INFO: Zero schema for the READ side (posts, users, communities, trends).
 *
 * Client-side names are domain-ish (camelCase); `.from()` maps them to the database names, so renaming a
 * database column only touches this file. Requirements Zero puts on the backend (not met by the MySQL schema yet):
 *   - zero-cache replicates from POSTGRES (logical replication), so these tables must exist in Postgres
 *     (e.g. replicated from MySQL, or the backend moves to Postgres);
 *   - ids must be readable as text, so expose the BINARY(16) ULIDs as base64url `text` columns/views;
 *   - timestamps arrive as epoch milliseconds (`number()`).
 * Check this file against the Zero version you install; its schema API has changed between releases.
 */
import { boolean, createSchema, number, relationships, string, table } from '@rocicorp/zero';

const user = table('user')
  .from('user_details')
  .columns({
    id: string(),
    firstName: string().from('first_name'),
    lastName: string().from('last_name'),
    handle: string(),
    avatarUrl: string().optional().from('profile_avatar_url'),
    createdAt: number().from('created_at'),
  })
  .primaryKey('id');

const post = table('post')
  .from('thread_channel_messages')
  .columns({
    id: string(),
    slug: string().from('slug_id'),
    content: string().optional(),
    parentId: string().optional().from('parent_id'),
    authorId: string().from('author_id'),
    repostOfId: string().optional().from('repost_id'),
    quoteOfId: string().optional().from('quote_id'),
    communityId: string().optional().from('channel_id'),
    hasReply: boolean().from('has_reply'),
    reactionCountUp: number().from('reaction_count_up'),
    reactionCountDown: number().from('reaction_count_down'),
    createdAt: number().from('created_at'),
    updatedAt: number().from('updated_at'),
  })
  .primaryKey('id');

const community = table('community')
  .from('thread_channels')
  .columns({
    id: string(),
    topic: string(),
    parentId: string().optional().from('parent_id'),
    creatorId: string().from('creator_id'),
    accessType: string().from('access_type'),
    isPinned: boolean().from('is_pinned'),
    createdAt: number().from('created_at'),
  })
  .primaryKey('id');

const communityMember = table('communityMember')
  .from('thread_channel_participants')
  .columns({
    communityId: string().from('channel_id'),
    userId: string().from('user_id'),
  })
  .primaryKey('communityId', 'userId');

const trend = table('trend')
  .from('thread_trend_tags')
  .columns({
    id: string(),
    tagValue: string().from('tag_value'),
    tagType: string().from('tag_type'),
    isHashTag: boolean().from('is_hash_tag'),
    tweetCount: number().from('tweet_count'),
    isTrending: boolean().from('is_trending'),
  })
  .primaryKey('id');

const postRelationships = relationships(post, ({ one }) => ({
  author: one({ sourceField: ['authorId'], destField: ['id'], destSchema: user }),
  repostOf: one({ sourceField: ['repostOfId'], destField: ['id'], destSchema: post }),
  quoteOf: one({ sourceField: ['quoteOfId'], destField: ['id'], destSchema: post }),
}));

const communityRelationships = relationships(community, ({ many }) => ({
  members: many({ sourceField: ['id'], destField: ['communityId'], destSchema: communityMember }),
}));

export const zeroSchema = createSchema({
  tables: [user, post, community, communityMember, trend],
  relationships: [postRelationships, communityRelationships],
});

export type ZeroSchema = typeof zeroSchema;

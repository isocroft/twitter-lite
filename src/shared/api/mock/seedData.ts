/**
 * @INFO: Development seed data (mirrors the seed rows in schema.sql; ids are the same ULIDs as base64url).
 * Used by the in-browser mock backend (auth/HTTP writes) AND the local live-query source (reads),
 * so both sides agree on users and ids. Not used when a real backend / Zero is configured.
 */
import type { TCommunity, TPost, TTrendTag, TUser } from '../../types/models';
import { idCreatedAt } from '../../lib/ulid';

export const MOCK_DEFAULT_PASSWORD = 'password123';

const at = (id: string) => new Date(idCreatedAt(id)).toISOString();

const user = (id: string, first_name: string, last_name: string, handle: string, email: string, avatar: string | null): TUser => ({
  id, first_name, last_name, handle, email, phone_number: null, profile_avatar_url: avatar,
  created_at: at(id), updated_at: at(id),
});

export const SEED_USERS: TUser[] = [
  user('AYzY2caAu30CWhU0xSwZ_Q', 'Akin', 'Lewi-Soyinka', 'oldakin', 'akinlwy.s@gmail.com', null),
  user('AYzeNxEAh9WPNF8tjaRV4Q', 'Tabitha', 'Ngorh', 'tabbylove', 'tabbi@yahoo.com', null),
  user('AYzjlFuABV-gE-SX-F8u5A', 'Eze', 'Barnabas', 'ezeglobal', 'eze4reel@hotmail.com', null),
  user('AYzo8aYAsPBglgJ3gI31Zg', 'Destiny', 'Okondo', '_destinyokondo', 'destiny.oko@gmail.com', null),
];

const [AKIN, TABITHA, EZE, DESTINY] = SEED_USERS;

const author = (u: TUser) => ({
  id: u.id, first_name: u.first_name, last_name: u.last_name, handle: u.handle, profile_avatar_url: u.profile_avatar_url,
});

const post = (
  id: string, slug_id: string, content: string | null, by: TUser,
  extra: Partial<Pick<TPost, 'parent_id' | 'repost_id' | 'quote_id' | 'channel_id' | 'has_reply'>> = {}
): TPost => ({
  id, slug_id, content, author_id: by.id, author: author(by),
  parent_id: null, repost_id: null, quote_id: null, channel_id: null, has_reply: 0,
  reaction_count_up: 0, reaction_count_down: 0, created_at: at(id), updated_at: at(id),
  ...extra,
});

const P = {
  p1: 'AZaK66BgOCEDsMYRDXM9Og', p2: 'AZaK-zDAe6VHnXwo7MQA7A', p3: 'AZaLCsEgvzvSWi7-glTXLw', p4: 'AZaLGlGAPa3y1B8JrpcZWw',
  p5: 'AZaLKeHg5qr_oZ_triOgDQ', p6: 'AZaLOXJAeU_bvNeUpY6Ugg', p7: 'AZaLSQKgPAZG0jrjNWlFjg', p8: 'AZaLWJMAkz5oRz4qzS8Mag',
  p9: 'AZaLaCNgHIJiV09JdM3x9g', p10: 'AZaLd7PApsDF8vCfE6-hGQ', p11: 'AZaLh0Qgj2lhuVtuQGtwrw', p12: 'AZaLltSAv2y56Vno9fYTfg',
  p13: 'AZaLpmTgnlPTa56j1QJQEA',
};

export const SEED_COMMUNITIES: TCommunity[] = [
  {
    id: 'AZP2DwYAgmGVY7ZqN1X6Nw', topic: 'Sleep & Wellness', parent_id: null, creator_id: TABITHA.id,
    messages_has_single_receipient: 0, access_type: 'open', is_pinned: 1, created_at: at('AZP2DwYAgmGVY7ZqN1X6Nw'),
    member_ids: [TABITHA.id, EZE.id],
  },
  {
    id: 'AZP8BOcAfPxIF6py_wPzAA', topic: 'AI Builders', parent_id: null, creator_id: DESTINY.id,
    messages_has_single_receipient: 0, access_type: 'open', is_pinned: 0, created_at: at('AZP8BOcAfPxIF6py_wPzAA'),
    member_ids: [DESTINY.id, EZE.id, TABITHA.id],
  },
  {
    id: 'AZQxqdAAXMpDOtjPZ2Caew', topic: 'Summer Travel Club', parent_id: null, creator_id: AKIN.id,
    messages_has_single_receipient: 0, access_type: 'invite-only', is_pinned: 0, created_at: at('AZQxqdAAXMpDOtjPZ2Caew'),
    member_ids: [AKIN.id, TABITHA.id],
  },
];

export const SEED_POSTS: TPost[] = [
  post(P.p1, 'ahskOR4', 'Initial post about the importance of good sleep habits.', TABITHA, { has_reply: 1 }),
  post(P.p2, 'scqlFK9', 'Absolutely! Lack of sleep affects productivity.', EZE, { parent_id: P.p1, has_reply: 1 }),
  post(P.p3, 'lkbvCD3', 'Another root thread: Best places to visit in the summer.', TABITHA, { has_reply: 1 }),
  post(P.p4, 'powtRT8', 'I recommend the Amalfi Coast in Italy!', AKIN, { parent_id: P.p3, has_reply: 1 }),
  post(P.p5, 'ghdyOX1', 'I find a consistent bedtime routine helps me most.', TABITHA, { parent_id: P.p1 }),
  post(P.p6, 'zawmJP7', 'Do you have any specific tips for improving sleep quality? @tabbylove', EZE, { parent_id: P.p2 }),
  post(P.p7, 'uleeSZ6', 'Discussing the latest advancements in AI. #AI', DESTINY, { has_reply: 1, channel_id: SEED_COMMUNITIES[1].id }),
  post(P.p8, 'aegbNU2', 'Generative AI has been revolutionary.', EZE, { parent_id: P.p7 }),
  post(P.p9, 'tfcxQS5', 'Amalfi Coast is beautiful, but quite crowded in summer.', TABITHA, { parent_id: P.p4 }),
  post(P.p10, 'imweTR4', 'What are the ethical implications of AI?', DESTINY, { parent_id: P.p7 }),
  post(P.p11, 'rshlUY6', null, TABITHA, { repost_id: P.p10 }),
  post(P.p12, 'erplOG7', 'Lets get ready for the #FifaClubWorldCup2029. Yass!!', EZE),
  post(P.p13, 'qrpzKD5', null, TABITHA, { repost_id: P.p7 }),
];

export const SEED_TRENDS: TTrendTag[] = [
  { id: 'AZcoy5TApaIqcq37BYXDNg', tag_type: 'word', is_hash_tag: 1, tag_value: '#FifaClubWorldCup2029', tweet_count: 1, is_trending: 1 },
  { id: 'AZcozH8gf49aN9XiE2nTVw', tag_type: 'word', is_hash_tag: 0, tag_value: 'AI', tweet_count: 2, is_trending: 1 },
  { id: 'AZcozWmA38EDY3cxnt8ojA', tag_type: 'bigram', is_hash_tag: 0, tag_value: 'Amalfi Coast', tweet_count: 2, is_trending: 0 },
  { id: 'AZcozlPgHc4KOm1RuH6U9Q', tag_type: 'word', is_hash_tag: 0, tag_value: 'Yass', tweet_count: 1, is_trending: 0 },
];

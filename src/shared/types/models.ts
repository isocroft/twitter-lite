/**
 * @INFO: WIRE types - the exact JSON the HTTP API sends/receives (snake_case, ids as base64url ULID strings).
 * UI code should use the domain types in `./domain.ts`; `shared/api/mappers.ts` is the only place that
 * knows how one maps to the other, so the UI is not coupled to the database/API shape.
 */

export type TServerResponse<D extends object, M = string> = {
  status: number;
  message: M;
  data?: D;
  error?: string;
}

export type TUser = {
  id: string;
  first_name: string;
  last_name: string;
  handle: string;
  email: string;
  phone_number: string | null;
  profile_avatar_url?: string | null;
  /** @INFO: ISO-8601 strings as delivered by the JSON API (not `Date` instances) */
  created_at: string;
  updated_at: string;
}

export type AuthPayloadT = {
  access_token: string;
  refresh_token: string;
}

export type VerifyUserResponse = TServerResponse<AuthPayloadT, string>

export type LoginRequest = {
  email: string;
  password: string;
}

export type LoginResponse = TServerResponse<AuthPayloadT, string | string[]>

export type RegisterRequest = {
  first_name: string;
  last_name: string;
  handle: string;
  email: string;
  password: string;
  date_of_birth: string;
}

export type RegisterResponse = TServerResponse<{ id: string }, string | string[]>

export type ForgotPasswordRequest = {
  email: string;
}

export type ResetPasswordRequest = {
  token: string;
  new_password: string;
}

export type ForgotPasswordResponse = TServerResponse<{ requestId: string }, string>

export type ResetPasswordResponse = TServerResponse<{ requestId: string }, string[]>

export type ChangePasswordRequest = {
  new_password: string;
};

export type ChangePasswordResponse = TServerResponse<{ requestId: string }, string[]>;

/* ------------------------------------------------------------------ */
/* Posts / communities / trends (wire)                                 */
/* ------------------------------------------------------------------ */

export type TPostAuthor = Pick<TUser, 'id' | 'first_name' | 'last_name' | 'handle' | 'profile_avatar_url'>;

export type TPost = {
  id: string;
  slug_id: string;
  content: string | null;
  parent_id: string | null;
  author_id: string;
  repost_id: string | null;
  channel_id: string | null;
  quote_id: string | null;
  has_reply: boolean | 0 | 1;
  reaction_count_up: number;
  reaction_count_down: number;
  created_at: string;
  updated_at: string;
  author?: TPostAuthor;
}

export type CreatePostRequest = {
  content: string | null;
  parent_id?: string | null;
  repost_id?: string | null;
  quote_id?: string | null;
  channel_id?: string | null;
}

export type CreatePostResponse = TServerResponse<TPost, string | string[]>;

export type TCommunity = {
  id: string;
  topic: string;
  parent_id: string | null;
  creator_id: string;
  messages_has_single_receipient: boolean | 0 | 1;
  access_type: 'open' | 'invite-only' | 'follow-only';
  is_pinned: boolean | 0 | 1;
  created_at: string;
  member_ids?: string[];
}

export type CreateCommunityRequest = {
  topic: string;
  access_type: 'open' | 'invite-only';
}

export type CreateCommunityResponse = TServerResponse<TCommunity, string | string[]>;

export type TTrendTag = {
  id: string;
  tag_value: string;
  is_hash_tag: boolean | 0 | 1;
  tweet_count: number;
  is_trending: boolean | 0 | 1;
  tag_type: 'word' | 'bigram' | 'trigram';
}

export type FollowResponse = TServerResponse<{ follow_source: string; follow_target: string }, string>;

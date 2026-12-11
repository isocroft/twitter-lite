/**
 * @INFO: In-browser mock backend for `VITE_DEV_ENV_PATCH=on` (no server needed).
 * Answers every HTTP WRITE the app makes (auth, posts, follows, communities) through axios-mock-adapter.
 * Reads of posts/communities come from the live-query worker, which shares `seedData.ts` with this file.
 * Users and password-reset tokens persist in localStorage so logins survive reloads.
 */
import type AxiosMockAdapter from 'axios-mock-adapter';
import type { AxiosRequestConfig } from 'axios';

import { getAxiosMock } from '../axiosPoweredClient';
import { Endpoints } from '../endpoints';
import { MOCK_DEFAULT_PASSWORD, SEED_USERS } from './seedData';
import { newId } from '../../lib/ulid';
import { MAX_POST_CHARACTERS } from '../../config/constants';

import type {
  CreateCommunityRequest,
  CreatePostRequest,
  RegisterRequest,
  TCommunity,
  TPost,
  TUser,
} from '../../types/models';

type MockUserRecord = TUser & { password_hash: string };
type MockDb = { users: MockUserRecord[]; resetTokens: Record<string, string>; seedVersion: number };

const STORAGE_KEY = 'twitter-lite:mock-db';
const SEED_VERSION = 1;
const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;

const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

async function loadDb(): Promise<MockDb> {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as MockDb | null;
    if (stored && stored.seedVersion === SEED_VERSION) {
      return stored;
    }
  } catch {
    /* @HINT: corrupt or unavailable storage - start from the seed */
  }

  const defaultHash = await sha256(MOCK_DEFAULT_PASSWORD);
  const db: MockDb = {
    users: SEED_USERS.map((user) => ({ ...user, password_hash: defaultHash })),
    resetTokens: {},
    seedVersion: SEED_VERSION,
  };
  saveDb(db);
  return db;
}

function saveDb(db: MockDb) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* @HINT: storage full/blocked - the mock keeps working for this session */
  }
}

const publicUser = ({ password_hash: _hash, ...user }: MockUserRecord): TUser => user;

/* ------------------------------------------------------------------ */
/* Tokens (opaque to the app; base64url JSON so the mock can read them) */
/* ------------------------------------------------------------------ */

const encodeToken = (payload: Record<string, unknown>) =>
  btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const decodeToken = (token: string): Record<string, unknown> | null => {
  try {
    const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)));
  } catch {
    return null;
  }
};

const issueTokens = (userId: string) => ({
  access_token: encodeToken({ sub: userId, kind: 'access', exp: Date.now() + ACCESS_TOKEN_TTL_MS }),
  refresh_token: encodeToken({ sub: userId, kind: 'refresh', nonce: newId() }),
});

const readBody = <T>(config: AxiosRequestConfig): T => {
  if (typeof config.data === 'string') {
    try {
      return JSON.parse(config.data) as T;
    } catch {
      return {} as T;
    }
  }
  return (config.data ?? {}) as T;
};

async function authenticatedUser(config: AxiosRequestConfig): Promise<MockUserRecord | null> {
  const header = String((config.headers as Record<string, unknown> | undefined)?.Authorization ?? '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = decodeToken(token);

  if (!payload || payload.kind !== 'access' || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
    return null;
  }

  const db = await loadDb();
  return db.users.find((user) => user.id === payload.sub) ?? null;
}

const unauthorized = () => [401, { status: 401, message: 'Your session has expired. Please log in again.' }] as const;
const ok = <D>(data: D, status = 200) => [status, { status, message: 'OK', data }] as const;
const fail = (status: number, message: string | string[]) => [status, { status, message }] as const;

const pathPattern = (path: string) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

const randomSlug = () => {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(7));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
};

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

function registerRoutes(mock: AxiosMockAdapter) {
  mock.onPost(pathPattern(Endpoints.login)).reply(async (config) => {
    const { email = '', password = '' } = readBody<{ email?: string; password?: string }>(config);
    const db = await loadDb();
    const user = db.users.find((candidate) => candidate.email.toLowerCase() === email.trim().toLowerCase());

    if (!user || user.password_hash !== await sha256(password)) {
      return fail(401, 'Invalid email or password');
    }

    return ok(issueTokens(user.id));
  });

  mock.onPost(pathPattern(Endpoints.refresh)).reply(async (config) => {
    const { refresh_token = '' } = readBody<{ refresh_token?: string }>(config);
    const payload = decodeToken(refresh_token);
    const db = await loadDb();

    if (!payload || payload.kind !== 'refresh' || !db.users.some((user) => user.id === payload.sub)) {
      return fail(401, 'Refresh token is invalid');
    }

    return ok(issueTokens(String(payload.sub)));
  });

  mock.onPost(pathPattern(Endpoints.logout)).reply(() => ok({ loggedOut: true }));

  mock.onPost(pathPattern(Endpoints.register)).reply(async (config) => {
    const body = readBody<Partial<RegisterRequest>>(config);
    const errors: string[] = [];
    const handle = (body.handle ?? '').trim().replace(/^@/, '');

    if (!body.first_name?.trim()) errors.push('First name is required');
    if (!body.last_name?.trim()) errors.push('Last name is required');
    if (!/^\w{1,30}$/.test(handle)) errors.push('Handle must be 1-30 letters, numbers or underscores');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email ?? '')) errors.push('Enter a valid email address');
    if ((body.password ?? '').length < 8) errors.push('Password must be at least 8 characters');
    if (!body.date_of_birth) errors.push('Date of birth is required');

    const db = await loadDb();
    if (db.users.some((user) => user.email.toLowerCase() === body.email?.toLowerCase())) errors.push('That email is already registered');
    if (db.users.some((user) => user.handle.toLowerCase() === handle.toLowerCase())) errors.push('That handle is taken');

    if (errors.length > 0) {
      return fail(422, errors);
    }

    const now = new Date().toISOString();
    const record: MockUserRecord = {
      id: newId(),
      first_name: body.first_name!.trim(),
      last_name: body.last_name!.trim(),
      handle,
      email: body.email!.trim(),
      phone_number: null,
      profile_avatar_url: null,
      created_at: now,
      updated_at: now,
      password_hash: await sha256(body.password!),
    };

    db.users.push(record);
    saveDb(db);
    return ok({ id: record.id, user: publicUser(record) }, 201);
  });

  mock.onPost(pathPattern(Endpoints.forgotPassword)).reply(async (config) => {
    const { email = '' } = readBody<{ email?: string }>(config);
    const db = await loadDb();
    const user = db.users.find((candidate) => candidate.email.toLowerCase() === email.trim().toLowerCase());

    /* @INFO: same answer whether or not the email exists (no account enumeration) */
    if (user) {
      const token = newId();
      db.resetTokens[token] = user.id;
      saveDb(db);
      console.info(`[mock backend] Password reset link: ${window.location.origin}/reset-password?token=${token}`);
    }

    return ok({ requestId: newId() });
  });

  mock.onPost(pathPattern(Endpoints.resetPassword)).reply(async (config) => {
    const { token = '', new_password = '' } = readBody<{ token?: string; new_password?: string }>(config);
    const db = await loadDb();
    const userId = db.resetTokens[token];

    if (!userId) {
      return fail(400, ['This reset link is invalid or has already been used']);
    }
    if (new_password.length < 8) {
      return fail(422, ['Password must be at least 8 characters']);
    }

    const user = db.users.find((candidate) => candidate.id === userId);
    if (user) {
      user.password_hash = await sha256(new_password);
      user.updated_at = new Date().toISOString();
    }
    delete db.resetTokens[token];
    saveDb(db);

    return ok({ requestId: newId() });
  });

  mock.onGet(pathPattern(Endpoints.me)).reply(async (config) => {
    const user = await authenticatedUser(config);
    return user ? ok(publicUser(user)) : unauthorized();
  });

  mock.onPost(pathPattern(Endpoints.posts)).reply(async (config) => {
    const user = await authenticatedUser(config);
    if (!user) return unauthorized();

    const body = readBody<CreatePostRequest>(config);
    const content = body.content?.trim() || null;

    if (content === null && !body.repost_id) {
      return fail(422, ['A post needs some text']);
    }
    if (content !== null && content.length > MAX_POST_CHARACTERS) {
      return fail(422, [`Posts can be at most ${MAX_POST_CHARACTERS} characters`]);
    }
    if (body.repost_id && body.quote_id) {
      return fail(422, ['A post cannot be both a repost and a quote']);
    }

    const now = new Date().toISOString();
    const post: TPost = {
      id: newId(),
      slug_id: randomSlug(),
      content,
      parent_id: body.parent_id ?? null,
      author_id: user.id,
      repost_id: body.repost_id ?? null,
      channel_id: body.channel_id ?? null,
      quote_id: body.quote_id ?? null,
      has_reply: 0,
      reaction_count_up: 0,
      reaction_count_down: 0,
      created_at: now,
      updated_at: now,
      author: {
        id: user.id, first_name: user.first_name, last_name: user.last_name,
        handle: user.handle, profile_avatar_url: user.profile_avatar_url ?? null,
      },
    };

    return ok(post, 201);
  });

  mock.onPost(/\/users\/[^/]+\/followers$/).reply(async (config) => {
    const user = await authenticatedUser(config);
    if (!user) return unauthorized();
    const target = decodeURIComponent(String(config.url).split('/users/')[1]?.split('/')[0] ?? '');
    return ok({ follow_source: user.id, follow_target: target }, 201);
  });

  mock.onDelete(/\/users\/[^/]+\/followers$/).reply(async (config) => {
    const user = await authenticatedUser(config);
    if (!user) return unauthorized();
    const target = decodeURIComponent(String(config.url).split('/users/')[1]?.split('/')[0] ?? '');
    return ok({ follow_source: user.id, follow_target: target });
  });

  mock.onPost(pathPattern(Endpoints.communities)).reply(async (config) => {
    const user = await authenticatedUser(config);
    if (!user) return unauthorized();

    const body = readBody<Partial<CreateCommunityRequest>>(config);
    const topic = body.topic?.trim() ?? '';
    if (topic.length < 3 || topic.length > 100) {
      return fail(422, ['Community name must be 3-100 characters']);
    }

    const community: TCommunity = {
      id: newId(),
      topic,
      parent_id: null,
      creator_id: user.id,
      messages_has_single_receipient: 0,
      access_type: body.access_type === 'invite-only' ? 'invite-only' : 'open',
      is_pinned: 0,
      created_at: new Date().toISOString(),
      member_ids: [user.id],
    };

    return ok(community, 201);
  });

  mock.onPost(/\/communities\/[^/]+\/members$/).reply(async (config) => {
    const user = await authenticatedUser(config);
    if (!user) return unauthorized();
    return ok({ joined: true, user_id: user.id }, 201);
  });
}

let installed = false;

/** Installs the mock routes once (no-op when mocking is off) */
export function installMockServer() {
  const mock = getAxiosMock();
  if (!mock || installed) {
    return;
  }
  installed = true;
  registerRoutes(mock);

  if (import.meta.env.DEV) {
    console.info(`[mock backend] active - seed accounts use the password "${MOCK_DEFAULT_PASSWORD}", e.g. tabbi@yahoo.com`);
  }
}

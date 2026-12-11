const parsedTimeoutSeconds = Number(import.meta.env.VITE_API_TIMEOUT_SECONDS);

export const API_BASE_URL = `${import.meta.env.VITE_API_SERVER_BASE_URL}/api/v1/backoffice/`;
export const REMOTE_API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL ?? "");

/**
 * @INFO: Value is in SECONDS (falls back to `0`, i.e. "no timeout", when the env var is missing or invalid).
 * Multiply by `1000` wherever milliseconds are needed (e.g. the Axios `timeout` option).
 */
export const REMOTE_API_TIMEOUT_SECONDS = Number.isFinite(parsedTimeoutSeconds) ? parsedTimeoutSeconds : 0;

export const LOGIN_PATHNAME = import.meta.env.VITE_LOGIN_PATHNAME || "/login";
export const LOGIN_REDIRECT_PATHNAME = import.meta.env.VITE_LOGIN_REDIRECT_PATHNAME || "/home";

export const UnProtectedRoutePathnames: string[] = [
  LOGIN_PATHNAME,
  "/register",
  "/forgot-password",
  "/reset-password"
].filter((pathname): pathname is string => typeof pathname === "string" && pathname.length > 0);

/* @NOTE: Key names/values (including the existing spelling) are intentionally left as-is so other code keeps working. */
export const QueryKey = {
  AuthPayload: 'authPayload',
  DashboardMetrics: 'dashboardMetrics',
  UserProfile: 'userProfile',
  InvestmentList: 'investmentListing',
  RegisteredUsers: "getRegisteredUsers",
  UpdateRegisteredUsers: "updateRegisteredUsers",
  CreateInvestment: "createInvestmentForListing",
  UpdateInvestementListing: "updateInvestmentListing",
  DeleteInvestementListing: "deleteInvestmentListing",
  ActivateUser: "activateUser",
  DeactivateUser: "deactivateUser",
  ChangePassword: "executeChangePassword",
  ForgotPassword: "intiatePasswordReset",
  ResetPassword: "finalizePasswordReset",
  UpdateUserProfile: 'updateUserProfile',
  WalletBalance: 'walletBalance',
  Posts: 'posts',
  Login: 'login',
  Logout: 'logout',
  Register: 'register',
  CreatePost: 'createPost',
  FollowUser: 'followUser',
  Communities: 'communities',
  CreateCommunity: 'createCommunity',
  JoinCommunity: 'joinCommunity',
};

export const JWT_CACHE_STRATEGY = {
  COOKIE_MODE: "JWT_IN_COOKIE",
  STORAGE_MODE: "JWT_IN_STORAGE"
} as const;

export type JwtCacheStrategy = typeof JWT_CACHE_STRATEGY[keyof typeof JWT_CACHE_STRATEGY];

export const ACTIVE_JWT_CACHE_STRATEGY: JwtCacheStrategy =
  import.meta.env.VITE_JWT_CACHE_STRATEGY === JWT_CACHE_STRATEGY.COOKIE_MODE
    ? JWT_CACHE_STRATEGY.COOKIE_MODE
    : JWT_CACHE_STRATEGY.STORAGE_MODE;

export const AUTH_TOKEN_STORAGE_KEYS = {
  TOKEN_KEYNAME: 'access_token',
  R_TOKEN_KEYNAME: 'refresh_token',
  USER_KEYNAME: 'user'
};

/** @INFO: Dispatched on `window` whenever the auth-related browser storage entries are changed by the app itself. */
export const AUTH_STORAGE_CHANGE_EVENT = "lite:auth-storage-change";

/** @INFO: Must match `chk_content` on the posts table (`char_length(content) <= 280`) */
export const MAX_POST_CHARACTERS = 280;
export const MAX_DIRECT_MESSAGE_CHARACTERS = 400;
export const MAX_GROUP_PARTICIPANTS = 20;

/** @INFO: Sync URL / Server details (WebRTC signalling server, ICE, Remote Engine) */
export const ZERO_CACHE_URL = import.meta.env.VITE_ZERO_CACHE_URL || "";
export const SIGNALING_URL = import.meta.env.VITE_SIGNALING_URL || "";
export const SYNC_UPSTREAM_URL = import.meta.env.VITE_SYNC_UPSTREAM_URL || "";
export const ICE_SERVERS: RTCIceServer[] = (import.meta.env.VITE_ICE_SERVERS || "stun:stun.l.google.com:19302")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean)
  .map((urls) => ({ urls }));

export const TWO_MINUTES = 1000 * 60 * 2;
export const THREE_MINUTES = 1000 * 60 * 3;
export const FOUR_MINUTES = 1000 * 60 * 4;
export const SIX_MINUTES = 1000 * 60 * 6;
export const EIGHT_MINUTES = 1000 * 60 * 8;

export const TYPE_BOOLEAN = "boolean";
export const TYPE_NUMBER = "number";
export const TYPE_FLOAT = "float";
export const TYPE_INTEGER = "integer";
export const TYPE_STRING = "string";
export const TYPE_ARRAY = "array";
export const TYPE_OBJECT = "object";


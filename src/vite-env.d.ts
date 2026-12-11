/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_SERVER_BASE_URL?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_API_TIMEOUT_SECONDS?: string;
  readonly VITE_DEV_ENV_PATCH?: 'on' | 'off';
  readonly VITE_AUTH_LOGIN_API_ENDPOINT?: string;
  readonly VITE_AUTH_REFRESH_API_ENDPOINT?: string;
  readonly VITE_AUTH_LOGOUT_API_ENDPOINT?: string;
  readonly VITE_LOGIN_PATHNAME?: string;
  readonly VITE_LOGIN_REDIRECT_PATHNAME?: string;
  readonly VITE_JWT_CACHE_STRATEGY?: 'JWT_IN_STORAGE' | 'JWT_IN_COOKIE';
  readonly VITE_ZERO_CACHE_URL?: string;
  readonly VITE_SIGNALING_URL?: string;
  readonly VITE_SYNC_UPSTREAM_URL?: string;
  readonly VITE_ICE_SERVERS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { AxiosError } from "axios";
import { useBrowserStorage } from "react-busser";

import $axios, { setAxiosWithCredentials } from "@/shared/api/axiosPoweredClient";
import { Endpoints } from "@/shared/api/endpoints";
import { AUTH_STORAGE_CHANGE_EVENT, AUTH_TOKEN_STORAGE_KEYS, JWT_CACHE_STRATEGY, LOGIN_PATHNAME } from "@/shared/config/constants";

import type { AxiosResponse, AxiosRequestConfig, InternalAxiosRequestConfig } from "axios";
import type { JwtCacheStrategy } from "@/shared/config/constants";
import type { AuthPayloadT } from "@/shared/types/models";

type AuthHttpMethod = "post" | "put" | "patch";
type RetriableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

type JWTManagerConfigs = {
  mode: JwtCacheStrategy;
  TOKEN_KEYNAME: string;
  R_TOKEN_KEYNAME: string;
  USER_KEYNAME: string;
};

/* ------------------------------------------------------------------ */
/* Auth storage change notifications (same-tab + cross-tab)            */
/* ------------------------------------------------------------------ */

export const notifyAuthStorageChange = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_STORAGE_CHANGE_EVENT));
  }
};

/** @INFO: Stable `subscribe` function, ready to be used with `useSyncExternalStore(...)` */
export const subscribeToAuthStorage = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(AUTH_STORAGE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(AUTH_STORAGE_CHANGE_EVENT, onChange);
  };
};

/* ------------------------------------------------------------------ */
/* Error message helpers                                               */
/* ------------------------------------------------------------------ */

const expandOnError = (errorMessage: string, errorCode?: string, errorResponse?: AxiosResponse) => {
  if (errorMessage === "Network Error" && !errorResponse) {
    /* @HINT: The message returned below simply means that a CORS error occured OR the name resolution failed */
    return errorCode === undefined
      ? "We are currently updating our systems... Please try again later"
      : "Your ISP seems to have some other network-related issues";
  }
  return "The browser restricted access to the server response! Please contact admin";
};

const isCORSViolation = (request?: XMLHttpRequest, config?: AxiosRequestConfig) => {
  /* @INFO: `error.request` is undefined for config/cancellation errors, so bail out safely */
  if (!request || typeof request.getResponseHeader !== "function") {
    return false;
  }

  try {
    /* @INFO: resolving against the current origin keeps relative `baseURL`/`url` values from throwing */
    const backendBaseURL = new URL(config?.baseURL || config?.url || "", window.location.origin);
    const isCrossDomainRequest = backendBaseURL.host !== window.location.host;

    if (!isCrossDomainRequest) {
      return false;
    }

    const requestHasValidStatus = request.status >= 200 && request.status <= 508;
    const contentType = request.getResponseHeader("Content-Type");
    const allowedOrigin = (request.withCredentials
      ? request.getResponseHeader("Access-Control-Allow-Origin") || ""
      : "").trim();

    if (allowedOrigin === "*") {
      return true;
    }

    const hasAccessControlOnOrigin = allowedOrigin === backendBaseURL.origin.trim();

    return requestHasValidStatus && !hasAccessControlOnOrigin && contentType !== null;
  } catch {
    return false;
  }
};

/** @INFO: Reads the `message` the server sent (string or string[]), or `""` when there is none */
const getServerMessage = (error: AxiosError): string => {
  const rawMessage = (error?.response?.data as { message?: unknown } | undefined)?.message;

  if (typeof rawMessage === "string") {
    return rawMessage.trim();
  }

  if (Array.isArray(rawMessage)) {
    return rawMessage.filter((item): item is string => typeof item === "string").join(", ");
  }

  return "";
};

export const getMessageFromAxiosError = (error: AxiosError) => {
  let message = "";

  const isNotCORSViolation = !isCORSViolation(error?.request as XMLHttpRequest | undefined, error?.config);

  /* @CHECK: https://axios-http.com/docs/handling_errors */
  /* @SEE: https://www.intricatecloud.io/2020/03/how-to-handle-api-errors-in-your-web-app-using-axios/ */

  /* @HINT: These are the varying ranges of error(s) that can occur when making async HTTP requests */
  const isServerResponseEmpty = !error?.response && (Boolean(error?.request) && isNotCORSViolation) && error?.code !== "ERR_NETWORK";
  const isServerTimedOut = error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT";
  const isServerUnreachable = error?.code === "ECONNREFUSED";
  const isClientOffline = typeof window !== "undefined" ? !window.navigator.onLine : false;

  const errorMessagesMap = {
    unreachable: "Our systems are unreachable! Please try again later",
    timeout: "Our systems request(s) timed out! Please try again",
    indeterminate: "Something went wrong! Please try again",
    offline: "Your internet is unstable! Please check and try again"
  };

  switch (true) {
  case isClientOffline:
    message = errorMessagesMap["offline"];
    break;
  case isServerUnreachable:
    message = errorMessagesMap["unreachable"];
    break;
  case isServerTimedOut:
    message = errorMessagesMap["timeout"];
    break;
  case isServerResponseEmpty:
    message = "Our systems response returned empty! Please try again";
    break;
  default:
    if (error?.response) {
      /* @INFO: keep server-provided messages (e.g. validation / "invalid credentials") for client errors */
      const serverMessage = error.response.status < 500 ? getServerMessage(error) : "";
      message = serverMessage || errorMessagesMap["indeterminate"];
    } else {
      message = expandOnError(error?.message ?? "", error?.code, error?.response);
    }
  }

  return message;
};

/** @INFO: Message for any thrown value (axios errors get the friendly mapping above) */
export const getErrorMessage = (error: unknown): string => {
  if (error instanceof AxiosError) {
    return error.message || getMessageFromAxiosError(error);
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Something went wrong! Please try again";
};

const toFriendlyError = (error: AxiosError) => {
  const message = getMessageFromAxiosError(error);

  if (message === "") {
    return error;
  }

  return new AxiosError(
    message,
    error?.code || "ERR_UNKNOWN",
    error?.config,
    error?.request,
    error?.response
  );
};

/* ------------------------------------------------------------------ */
/* Token payload helpers                                               */
/* ------------------------------------------------------------------ */

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/**
 * @INFO: Single place that knows where the tokens live in a login/refresh response
 * (`{ status, message, data: { access_token, refresh_token } }`, tolerating a flat body too).
 */
const readAuthPayload = (body: unknown): Partial<AuthPayloadT> => {
  if (!isRecord(body)) {
    return {};
  }

  const candidate = isRecord(body.data) ? body.data : body;

  return {
    access_token: typeof candidate.access_token === "string" ? candidate.access_token : undefined,
    refresh_token: typeof candidate.refresh_token === "string" ? candidate.refresh_token : undefined,
  };
};

/* ------------------------------------------------------------------ */
/* JWT manager                                                         */
/* ------------------------------------------------------------------ */

const useJWTManager = <
  RefreshTokenRequest extends object,
  RefreshTokenResponse extends object,
  FetchTokenRequest extends object,
  FetchTokenResponse extends object,
  ReleaseTokenRequest extends object
>({ configs }: { configs: JWTManagerConfigs }) => {
  const { mode, TOKEN_KEYNAME, R_TOKEN_KEYNAME, USER_KEYNAME } = configs;
  const storage = useBrowserStorage({ storageType: "local" });
  const storageRef = useRef(storage);
  const accessTokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<string> | null>(null);

  useEffect(() => {
    storageRef.current = storage;
  });

  const api = useMemo(() => {
    const isStorageMode = mode === JWT_CACHE_STRATEGY.STORAGE_MODE;
    const method: AuthHttpMethod = "post";
    const endpoints = {
      login: Endpoints.login,
      refresh: Endpoints.refresh,
      logout: Endpoints.logout,
    };

    const isAuthEndpoint = (url?: string) => Boolean(url) && Object.values(endpoints).includes(url as string);
    const isCredentialEndpoint = (url?: string) => Boolean(url) && (url === endpoints.login || url === endpoints.refresh);

    const getAccessToken = (): string | null => {
      return accessTokenRef.current ?? (storageRef.current.getFromStorage<string>(TOKEN_KEYNAME, null) || null);
    };

    const getRefreshToken = (): string => storageRef.current.getFromStorage<string>(R_TOKEN_KEYNAME, "") || "";

    const persistTokens = (tokens: Partial<AuthPayloadT>) => {
      const { setToStorage } = storageRef.current;

      if (tokens.access_token) {
        accessTokenRef.current = tokens.access_token;
        setToStorage(TOKEN_KEYNAME, tokens.access_token);
      }

      if (tokens.refresh_token) {
        setToStorage(R_TOKEN_KEYNAME, tokens.refresh_token);
      }

      notifyAuthStorageChange();
    };

    const redirectToLoginPage = () => {
      if (window.location.pathname !== LOGIN_PATHNAME) {
        window.location.replace(`${LOGIN_PATHNAME}?redirectBack=${encodeURIComponent(window.location.href)}`);
      }
    };

    const fetchToken = async (payload: FetchTokenRequest): Promise<void> => {
      const response = await $axios.request<FetchTokenResponse>({ url: endpoints.login, method, data: payload });

      if (isStorageMode) {
        const tokens = readAuthPayload(response.data);

        if (!tokens.access_token) {
          throw new Error("login response did not include an access token");
        }

        persistTokens(tokens);
        return;
      }

      notifyAuthStorageChange();
    };

    /* @INFO: parallel 401s share ONE in-flight refresh instead of failing/logging the user out */
    const refreshToken = (payload: RefreshTokenRequest): Promise<string> => {
      if (refreshPromiseRef.current) {
        return refreshPromiseRef.current;
      }

      const pendingRefresh = $axios
        .request<RefreshTokenResponse>({ url: endpoints.refresh, method, data: payload })
        .then((response) => {
          if (!isStorageMode) {
            notifyAuthStorageChange();
            return "";
          }

          const tokens = readAuthPayload(response.data);

          if (!tokens.access_token) {
            throw new Error("refresh response did not include an access token");
          }

          persistTokens(tokens);
          return tokens.access_token;
        })
        .finally(() => {
          refreshPromiseRef.current = null;
        });

      refreshPromiseRef.current = pendingRefresh;
      return pendingRefresh;
    };

    const releaseToken = (payload: ReleaseTokenRequest): Promise<void> => {
      const onReleaseTokenSettled = () => {
        const { clearFromStorage } = storageRef.current;

        accessTokenRef.current = null;

        if (isStorageMode) {
          clearFromStorage(TOKEN_KEYNAME);
          clearFromStorage(R_TOKEN_KEYNAME);
        }

        clearFromStorage(USER_KEYNAME);
        notifyAuthStorageChange();
      };

      return $axios
        .request({ url: endpoints.logout, method, data: payload })
        .then(onReleaseTokenSettled, onReleaseTokenSettled);
    };

    return {
      isStorageMode,
      isAuthEndpoint,
      isCredentialEndpoint,
      getAccessToken,
      getRefreshToken,
      redirectToLoginPage,
      fetchToken,
      refreshToken,
      releaseToken,
    };
  }, [mode, TOKEN_KEYNAME, R_TOKEN_KEYNAME, USER_KEYNAME]);

  /**
   * @INFO: Layout effect (not a `useState` initializer) so that interceptors are registered/ejected correctly
   * under StrictMode, and registered before any child component's effects fire their first requests.
   */
  useLayoutEffect(() => {
    setAxiosWithCredentials(mode === JWT_CACHE_STRATEGY.COOKIE_MODE);

    const requestInterceptorId = $axios.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        const isRetry = Boolean((config as RetriableRequestConfig)._retry);

        if (api.isStorageMode && !isRetry && !api.isCredentialEndpoint(config.url)) {
          const accessToken = api.getAccessToken();

          if (accessToken) {
            config.headers.Authorization = `Bearer ${accessToken}`;
          }
        }

        return config;
      },
      (error: AxiosError) => Promise.reject(error)
    );

    const responseInterceptorId = $axios.interceptors.response.use(
      (response: AxiosResponse) => {
        if (!response) {
          return Promise.reject(new AxiosError(
            "The server returned an empty response! Please contact admin",
            "ERR_EMPTY_RESPONSE"
          ));
        }

        return response;
      },
      async (error: AxiosError) => {
        const originalRequestConfig = error?.config as RetriableRequestConfig | undefined;
        const isUnauthorized = error?.response?.status === 401;
        const isOnLoginPage = window.location.pathname === LOGIN_PATHNAME;

        if (
          isUnauthorized
          && originalRequestConfig
          && !originalRequestConfig._retry
          && !api.isAuthEndpoint(originalRequestConfig.url)
          && !isOnLoginPage
        ) {
          originalRequestConfig._retry = true;

          let newAccessToken = "";

          try {
            newAccessToken = await api.refreshToken({ refresh_token: api.getRefreshToken() } as unknown as RefreshTokenRequest);
          } catch {
            await api.releaseToken({ token: api.getRefreshToken() } as unknown as ReleaseTokenRequest);
            api.redirectToLoginPage();
            throw toFriendlyError(error);
          }

          if (api.isStorageMode) {
            originalRequestConfig.headers.Authorization = `Bearer ${newAccessToken}`;
          }

          return $axios(originalRequestConfig);
        }

        throw toFriendlyError(error);
      }
    );

    return () => {
      $axios.interceptors.response.eject(responseInterceptorId);
      $axios.interceptors.request.eject(requestInterceptorId);
    };
  }, [api, mode]);

  return useMemo(() => {
    return {
      redirectToLoginPage: api.redirectToLoginPage,
      getRefreshToken: api.getRefreshToken,
      fetchToken: (payload: FetchTokenRequest) => api.fetchToken(payload),
      refreshToken: (payload: RefreshTokenRequest) => {
        return api.refreshToken(payload).catch(async (error: unknown) => {
          await api.releaseToken({ token: api.getRefreshToken() } as unknown as ReleaseTokenRequest);
          throw error;
        });
      },
      releaseToken: (payload: ReleaseTokenRequest) => api.releaseToken(payload),
    } as const;
  }, [api]);
};

/* ------------------------------------------------------------------ */
/* Public hook                                                         */
/* ------------------------------------------------------------------ */

type AuthServiceProviderConfigs = {
  TOKEN_KEYNAME?: string;
  R_TOKEN_KEYNAME?: string;
  USER_KEYNAME?: string;
  MODE?: JwtCacheStrategy;
};

export const useAuthServiceProvider = <
  RefreshRequestData extends object,
  RefreshResponseData extends object,
  LoginRequestData extends object,
  LoginResponseData extends object,
  LogoutRequestData extends object
>({
  TOKEN_KEYNAME = AUTH_TOKEN_STORAGE_KEYS.TOKEN_KEYNAME,
  R_TOKEN_KEYNAME = AUTH_TOKEN_STORAGE_KEYS.R_TOKEN_KEYNAME,
  USER_KEYNAME = AUTH_TOKEN_STORAGE_KEYS.USER_KEYNAME,
  MODE = JWT_CACHE_STRATEGY.STORAGE_MODE
}: AuthServiceProviderConfigs = {}) => {
  const { releaseToken, fetchToken, redirectToLoginPage, getRefreshToken } = useJWTManager<
    RefreshRequestData, RefreshResponseData, LoginRequestData, LoginResponseData, LogoutRequestData
  >({
    configs: { mode: MODE, TOKEN_KEYNAME, R_TOKEN_KEYNAME, USER_KEYNAME }
  });

  return useMemo(() => {
    return {
      getRefreshToken,
      loginMutationFn(payload: LoginRequestData) {
        return fetchToken(payload);
      },
      logoutMutationFn(payload: LogoutRequestData) {
        return releaseToken(payload).then(
          redirectToLoginPage,
          redirectToLoginPage
        );
      }
    } as const;
  }, [fetchToken, releaseToken, redirectToLoginPage, getRefreshToken]);
};

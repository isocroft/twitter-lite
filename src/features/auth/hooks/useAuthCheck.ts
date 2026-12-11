import { useEffect, useState } from 'react';
/* @INFO: React Router v5.3 - `useHistory` (v6's `useNavigate` doesn't exist in v5) */
import { useHistory, useLocation } from 'react-router-dom';

import { useGetUser } from './useGetUser';
import { useAuthConfig } from '../context/AuthProvider';

import { LOGIN_PATHNAME, LOGIN_REDIRECT_PATHNAME, UnProtectedRoutePathnames } from '@/shared/config/constants';

const normalizePathname = (pathname: string) => {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
};

const unProtectedPathnames = UnProtectedRoutePathnames.map(normalizePathname);

/** @INFO: compares router pathnames (basename already stripped), ignoring a trailing slash */
export const isUnProtectedPathname = (pathname: string) => unProtectedPathnames.includes(normalizePathname(pathname));

let activeAuthChecks = 0;

/**
 * @INFO: Call this hook ONCE (e.g. in the route guard / layout). Every call owns its own user query observer
 * and redirect effect, so using it in several components at the same time duplicates checks and redirects.
 * (`<AuthGate />` calls it and shares the result through context.)
 */
export const useAuthCheck = () => {
    const { tokenStorageKeys: keys, tokenStorageMode } = useAuthConfig();
    const history = useHistory();
    const { pathname } = useLocation();
    const [hash] = useState(() => Date.now());
    const {
        data: isAuthenticated,
        checkIfUserAuthValid,
        isInitialLoading,
        getAuthUser,
        setAuthUser,
        clearAuthUser,
    } = useGetUser({ networkMode: "online", keys, mode: tokenStorageMode, hash });
    const isOnUnProtectedPath = isUnProtectedPathname(pathname);

    useEffect(() => {
        activeAuthChecks += 1;

        if (import.meta.env.DEV && activeAuthChecks > 1) {
            console.warn('`useAuthCheck()` is used more than once at the same time; call it once and share the result.');
        }

        return () => {
            activeAuthChecks -= 1;
        };
    }, []);

    useEffect(() => {
        /* @INFO: wait until the user check has settled before deciding anything */
        if (isInitialLoading) {
            return;
        }

        if (isAuthenticated) {
            if (isOnUnProtectedPath) {
                history.replace(LOGIN_REDIRECT_PATHNAME);
            }
            return;
        }

        let isCancelled = false;

        const redirectToLogin = () => {
            if (!isCancelled && !isOnUnProtectedPath) {
                history.replace(LOGIN_PATHNAME);
            }
        };

        checkIfUserAuthValid().then(
            ({ data: isStillAuthenticated }) => {
                /* @INFO: resolved as "not authenticated" (no token / no user) -> send the visitor to login */
                if (!isStillAuthenticated) {
                    redirectToLogin();
                }
            },
            redirectToLogin
        );

        return () => {
            isCancelled = true;
        };
    }, [isAuthenticated, isInitialLoading, isOnUnProtectedPath, checkIfUserAuthValid, history]);

    /* @INFO: still waiting on the user check, or about to be redirected (authenticated visitor on a public page,
       unauthenticated visitor on a protected page); public pages are never "loading" for a visitor who is logged out. */
    const isRedirecting = isOnUnProtectedPath ? isAuthenticated : !isAuthenticated;

    return {
        get user () {
          return isAuthenticated ? getAuthUser() : null
        },
        isAuthenticated,
        isLoading: isInitialLoading || isRedirecting,
        clearAuthUser,
        setAuthUser
    } as const
};

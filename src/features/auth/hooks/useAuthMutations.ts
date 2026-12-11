import { useMutation } from '@tanstack/react-query';

import { useAuthCallbacks } from '../context/AuthProvider';
import { useCurrentSession } from '@/app/AuthGate';
import { authApi } from '../api/authApi';
import { QueryKey } from '@/shared/config/constants';

import type { AxiosError } from 'axios';
import type {
  ForgotPasswordRequest,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  ResetPasswordRequest,
} from '@/shared/types/models';

/**
 * @INFO: Login. The redirect after a successful login is done by `useAuthCheck()` (inside `<AuthGate />`):
 * the new token makes the user query run, and an authenticated visitor on /login is sent to the home page.
 */
export const useAuthLogin = () => {
  const { setAuthUser, isLoading: isWaitingForAuthCheck } = useCurrentSession();
  const { loginMutationCallback } = useAuthCallbacks();
  const { mutate: login, isPending: isLoading, ...rest } = useMutation<void, AxiosError<LoginResponse>, LoginRequest>({
    mutationKey: [QueryKey.Login],
    mutationFn: loginMutationCallback
  });

  return { login, setAuthUser, isLoading, isWaitingForAuthCheck, ...rest };
};

export const useRegister = () => {
  return useMutation({
    mutationKey: [QueryKey.Register],
    mutationFn: (payload: RegisterRequest) => authApi.register(payload),
  });
};

export const useForgotPassword = () => {
  return useMutation({
    mutationKey: [QueryKey.ForgotPassword],
    mutationFn: (payload: ForgotPasswordRequest) => authApi.forgotPassword(payload),
  });
};

export const useResetPassword = () => {
  return useMutation({
    mutationKey: [QueryKey.ResetPassword],
    mutationFn: (payload: ResetPasswordRequest) => authApi.resetPassword(payload),
  });
};

export const useLogout = () => {
  const { logoutMutationCallback, getRefreshToken } = useAuthCallbacks();
  return useMutation({
    mutationKey: [QueryKey.Logout],
    mutationFn: () => logoutMutationCallback({ token: getRefreshToken() }),
  });
};

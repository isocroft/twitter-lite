import { $client } from '@/shared/api/axiosPoweredClient';
import { Endpoints } from '@/shared/api/endpoints';

import type {
  ForgotPasswordRequest,
  RegisterRequest,
  ResetPasswordRequest,
} from '@/shared/types/models';

export const authApi = {
  register(payload: RegisterRequest) {
    return $client<{ id: string }, RegisterRequest, unknown, string | string[]>(Endpoints.register, 'POST', { body: payload });
  },
  forgotPassword(payload: ForgotPasswordRequest) {
    return $client<{ requestId: string }, ForgotPasswordRequest>(Endpoints.forgotPassword, 'POST', { body: payload });
  },
  resetPassword(payload: ResetPasswordRequest) {
    return $client<{ requestId: string }, ResetPasswordRequest, unknown, string[]>(Endpoints.resetPassword, 'POST', { body: payload });
  },
};

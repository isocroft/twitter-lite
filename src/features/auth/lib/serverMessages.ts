import { AxiosError } from 'axios';

import { getErrorMessage } from '../hooks/auth-helpers';

/** Turns an API error into displayable messages (keeps each validation message when the server sends a list) */
export function serverMessages(error: unknown): string[] {
  if (!error) return [];

  if (error instanceof AxiosError) {
    const message = (error.response?.data as { message?: unknown } | undefined)?.message;
    if (Array.isArray(message)) {
      return message.filter((item): item is string => typeof item === 'string');
    }
  }

  return [getErrorMessage(error)];
}

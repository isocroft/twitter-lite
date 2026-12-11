import { $client } from '@/shared/api/axiosPoweredClient';
import { Endpoints } from '@/shared/api/endpoints';

/** @INFO: The follow relationship itself is persisted over HTTP; counts/notifications travel through the CRDT layer */
export const followApi = {
  follow: (userId: string) => $client(Endpoints.follow(userId), 'POST', { body: {} }),
  unfollow: (userId: string) => $client(Endpoints.follow(userId), 'DELETE'),
};

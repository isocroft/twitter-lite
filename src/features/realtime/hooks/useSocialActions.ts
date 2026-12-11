import { useMemo } from 'react';

import { realtimeWorker } from '../client';

import type { PostRef } from '../types';
import type { ReactionKind, UserSummary } from '@/shared/types/domain';

/** @INFO: CRDT actions (each one becomes a Yjs update that is persisted and gossiped to peers) */
export function useSocialActions() {
  return useMemo(() => {
    const api = realtimeWorker();
    return {
      follow: (target: UserSummary) => api.follow(target),
      unfollow: (targetUserId: string) => api.unfollow(targetUserId),
      react: (post: PostRef, kind: ReactionKind, on: boolean) => api.react(post, kind, on),
      notifyMentions: (recipientIds: string[], post: PostRef) => api.notifyMentions(recipientIds, post),
      notifyReply: (parentAuthorId: string, reply: PostRef) => api.notifyReply(parentAuthorId, reply),
      markNotificationsRead: () => api.markNotificationsRead(),
      openDirectChannel: (other: UserSummary) => api.openDirectChannel(other),
      sendDirectMessage: (channelId: string, content: string) => api.sendDirectMessage(channelId, content),
      markChannelRead: (channelId: string) => api.markChannelRead(channelId),
    };
  }, []);
}

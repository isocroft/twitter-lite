import { useMutation } from '@tanstack/react-query';

import { postsApi } from '../api/postsApi';
import { ingestLocalChange, runLiveQuery } from '@/features/live-queries/client';
import { useSocialActions } from '@/features/realtime/hooks/useSocialActions';
import { useCurrentSession } from '@/app/AuthGate';
import { AppEvents, useAppBus } from '@/shared/lib/bus';
import { extractMentions } from '@/shared/lib/textParsing';
import { toPost } from '@/shared/api/mappers';
import { QueryKey } from '@/shared/config/constants';
import { useToast } from '@/shared/ui/Toasts';
import { getErrorMessage } from '@/features/auth/hooks/auth-helpers';

import type { NewPostInput } from '../api/postsApi';

type CreatePostVariables = NewPostInput & { replyToAuthorId?: string | null };

/**
 * @INFO: Creates a post over HTTP (TanStack Query mutation), then:
 * 1. hands the server's post to the read side (local live queries show it at once; Zero syncs it anyway),
 * 2. tells mentioned users / the parent's author through the CRDT layer (peer-to-peer notifications),
 * 3. fires `post:created` on the bus for any component that cares (e.g. closing the composer modal).
 */
export function useCreatePost() {
  const social = useSocialActions();
  const { profile } = useCurrentSession();
  const bus = useAppBus([AppEvents.POST_CREATED], 'useCreatePost');
  const toast = useToast();

  return useMutation({
    mutationKey: [QueryKey.CreatePost],
    mutationFn: ({ replyToAuthorId: _replyToAuthorId, ...input }: CreatePostVariables) => postsApi.create(input),
    onSuccess: async (created, variables) => {
      await ingestLocalChange({ type: 'post', post: created });

      const post = toPost(created);
      const ref = { id: post.id, authorId: post.authorId, preview: post.content?.slice(0, 120) ?? null };

      const handles = extractMentions(post.content).filter((handle) => handle !== profile?.handle.toLowerCase());
      if (handles.length > 0) {
        const users = await runLiveQuery({ name: 'usersByHandles', handles });
        if (users.length > 0) {
          void social.notifyMentions(users.map((user) => user.id), ref);
        }
      }

      if (variables.replyToAuthorId) {
        void social.notifyReply(variables.replyToAuthorId, ref);
      }

      bus.emit(AppEvents.POST_CREATED, post);
      toast(variables.repostOfId && !variables.content ? 'Reposted' : 'Your post was sent', 'success');
    },
    onError: (error) => {
      toast(getErrorMessage(error), 'error');
    },
  });
}

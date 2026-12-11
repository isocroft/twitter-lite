import { useMutation } from '@tanstack/react-query';

import { communitiesApi } from '../api/communitiesApi';
import { ingestLocalChange } from '@/features/live-queries/client';
import { getErrorMessage } from '@/features/auth/hooks/auth-helpers';
import { useToast } from '@/shared/ui/Toasts';
import { QueryKey } from '@/shared/config/constants';

import type { CommunityAccess } from '@/shared/types/domain';

export function useCreateCommunity() {
  const toast = useToast();
  return useMutation({
    mutationKey: [QueryKey.CreateCommunity],
    mutationFn: ({ name, access }: { name: string; access: CommunityAccess }) => communitiesApi.create(name, access),
    onSuccess: async (community) => {
      await ingestLocalChange({ type: 'community', community });
      toast(`"${community.topic}" was created`, 'success');
    },
  });
}

export function useJoinCommunity(communityId: string, userId: string | undefined) {
  const toast = useToast();
  return useMutation({
    mutationKey: [QueryKey.JoinCommunity, communityId],
    mutationFn: () => communitiesApi.join(communityId),
    onSuccess: async () => {
      if (userId) {
        await ingestLocalChange({ type: 'community-member', communityId, userId });
      }
      toast('You joined the community', 'success');
    },
    onError: (error) => toast(getErrorMessage(error), 'error'),
  });
}

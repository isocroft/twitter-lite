import { $client } from '@/shared/api/axiosPoweredClient';
import { Endpoints } from '@/shared/api/endpoints';

import type { CommunityAccess } from '@/shared/types/domain';
import type { CreateCommunityRequest, TCommunity } from '@/shared/types/models';

/** @INFO: Communities are `thread_channels` on the backend (open / invite-only); writes go over HTTP */
export const communitiesApi = {
  async create(name: string, access: CommunityAccess): Promise<TCommunity> {
    const response = await $client<TCommunity, CreateCommunityRequest, unknown, string | string[]>(
      Endpoints.communities, 'POST', { body: { topic: name, access_type: access } }
    );
    if (!response.data) throw new Error('The server did not return the new community');
    return response.data;
  },
  join: (communityId: string) => $client(Endpoints.communityMembers(communityId), 'POST', { body: {} }),
};

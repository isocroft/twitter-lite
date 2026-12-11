import { $client } from '@/shared/api/axiosPoweredClient';
import { Endpoints } from '@/shared/api/endpoints';

import type { CreatePostRequest, TPost } from '@/shared/types/models';

export type NewPostInput = {
  content: string | null;
  replyToId?: string | null;
  repostOfId?: string | null;
  quoteOfId?: string | null;
  communityId?: string | null;
};

/** @INFO: Post WRITES go over HTTP; reads come from the live-query worker */
export const postsApi = {
  async create(input: NewPostInput): Promise<TPost> {
    const body: CreatePostRequest = {
      content: input.content,
      parent_id: input.replyToId ?? null,
      repost_id: input.repostOfId ?? null,
      quote_id: input.quoteOfId ?? null,
      channel_id: input.communityId ?? null,
    };
    const response = await $client<TPost, CreatePostRequest, unknown, string | string[]>(Endpoints.posts, 'POST', { body });
    if (!response.data) {
      throw new Error('The server did not return the new post');
    }
    return response.data;
  },
};

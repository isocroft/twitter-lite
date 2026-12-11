import { PostItem } from './PostItem';
import { EmptyState, Spinner } from '@/shared/ui/Spinner';

import type { FeedPost } from '@/features/live-queries/types';

export function PostList({ posts, isLoading, emptyTitle, emptyBody, label }: {
  posts: FeedPost[] | undefined;
  isLoading: boolean;
  emptyTitle: string;
  emptyBody?: string;
  label: string;
}) {
  if (isLoading) {
    return <Spinner label="Loading posts" />;
  }

  if (!posts || posts.length === 0) {
    return <EmptyState title={emptyTitle}>{emptyBody}</EmptyState>;
  }

  return (
    <section className="tweet-thread-container" aria-label={label}>
      {posts.map((post) => <PostItem key={post.id} post={post} />)}
    </section>
  );
}

import { useParams } from 'react-router-dom';

import { PostItem } from '../components/PostItem';
import { PostComposer } from '../components/PostComposer';
import { useLiveQuery } from '@/features/live-queries/useLiveQuery';
import { PageHeader } from '@/app/layout/PageHeader';
import { EmptyState, Spinner } from '@/shared/ui/Spinner';

/** /status/@:handle/:slug - a post, the reply box and its replies (each reply links to its own thread) */
export function PostThreadPage() {
  const { handle, slug } = useParams<{ handle: string; slug: string }>();
  const { data: post, isLoading } = useLiveQuery({ name: 'post', handle, slug });
  const { data: replies } = useLiveQuery(post ? { name: 'replies', postId: post.id } : null);

  if (isLoading) {
    return <><PageHeader title="Post" showBack /><Spinner label="Loading post" /></>;
  }

  if (!post) {
    return (
      <>
        <PageHeader title="Post" showBack />
        <EmptyState title="This post doesn't exist">It may have been deleted, or the link is wrong.</EmptyState>
      </>
    );
  }

  const replyList = replies ?? [];

  return (
    <>
      <PageHeader title="Post" showBack />
      <section className="tweet-thread-container" aria-label="Post and replies">
        <PostItem post={post} focused connectBelow={replyList.length > 0} />
        <PostComposer replyTo={{ postId: post.id, authorId: post.authorId, handle: post.author?.handle ?? '' }} />
        {replyList.map((reply, index) => (
          <PostItem key={reply.id} post={reply} connectAbove={index > 0} connectBelow={index < replyList.length - 1} />
        ))}
      </section>
    </>
  );
}

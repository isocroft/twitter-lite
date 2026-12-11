import { PostComposer } from '../components/PostComposer';
import { PostList } from '../components/PostList';
import { useLiveQuery } from '@/features/live-queries/useLiveQuery';
import { PageHeader } from '@/app/layout/PageHeader';

export function HomePage() {
  const { data: posts, isLoading } = useLiveQuery({ name: 'timeline', limit: 50 });

  return (
    <>
      <PageHeader title="Home" />
      <PostComposer />
      <PostList
        posts={posts}
        isLoading={isLoading}
        label="Home timeline"
        emptyTitle="Nothing here yet"
        emptyBody="Posts from everyone show up here. Write the first one!"
      />
    </>
  );
}

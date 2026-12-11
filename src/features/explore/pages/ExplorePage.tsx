import { useState } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';

import { PostList } from '@/features/posts/components/PostList';
import { FollowButton } from '@/features/profile/components/FollowButton';
import { useLiveQuery } from '@/features/live-queries/useLiveQuery';
import { PageHeader } from '@/app/layout/PageHeader';
import { Avatar } from '@/shared/ui/Avatar';
import { Spinner } from '@/shared/ui/Spinner';
import '../styles/explore.css';

/** Search people, see trends, and (with ?q=) posts containing a word or #hashtag */
export function ExplorePage() {
  const history = useHistory();
  const { search } = useLocation();
  const q = new URLSearchParams(search).get('q') ?? '';
  const [input, setInput] = useState(q);

  const { data: trends, isLoading: trendsLoading } = useLiveQuery({ name: 'trends', limit: 10 });
  const { data: people } = useLiveQuery(input.trim() && !input.startsWith('#') ? { name: 'searchUsers', prefix: input.trim(), limit: 6 } : null);
  const { data: timeline, isLoading: postsLoading } = useLiveQuery(q ? { name: 'timeline', limit: 200 } : null);
  const matching = q ? (timeline ?? []).filter((post) => (post.content ?? post.repostOf?.content ?? '').toLowerCase().includes(q.toLowerCase())) : [];

  return (
    <>
      <PageHeader title="Explore" />
      <form
        role="search"
        className="explore-search"
        onSubmit={(event) => {
          event.preventDefault();
          history.push(`/explore?q=${encodeURIComponent(input.trim())}`);
        }}
      >
        <label htmlFor="explore-search" className="sr-only">Search people, words or #hashtags</label>
        <input
          id="explore-search"
          type="search"
          className="explore-search-input"
          placeholder="Search"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
      </form>

      {people && people.length > 0 ? (
        <section aria-label="People" className="explore-section">
          <h2 className="explore-heading">People</h2>
          <ul className="explore-people">
            {people.map((user) => (
              <li key={user.id} className="explore-person">
                <Link to={`/profile/${encodeURIComponent(user.handle)}`} className="explore-person-link">
                  <Avatar user={user} size={40} />
                  <span><strong>{user.displayName}</strong> <span className="tweet-owner-handle">@{user.handle}</span></span>
                </Link>
                <FollowButton user={user} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {q ? (
        <PostList posts={matching} isLoading={postsLoading} label={`Posts matching ${q}`} emptyTitle={`No posts for "${q}"`} />
      ) : (
        <section aria-label="Trends" className="explore-section">
          <h2 className="explore-heading">Trends</h2>
          {trendsLoading ? <Spinner label="Loading trends" /> : (
            <ol className="explore-trends">
              {(trends ?? []).map((trend) => (
                <li key={trend.id}>
                  <Link to={`/explore?q=${encodeURIComponent(trend.label)}`} className="explore-trend">
                    <span className="sidebar-meta">{trend.isTrending ? 'Trending' : 'Popular'}</span>
                    <strong>{trend.label}</strong>
                    <span className="sidebar-meta">{trend.postCount} {trend.postCount === 1 ? 'post' : 'posts'}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </>
  );
}

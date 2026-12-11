import { Link } from 'react-router-dom';

import { MeshStatusCard } from './MeshStatusCard';
import { FollowButton } from '@/features/profile/components/FollowButton';
import { useLiveQuery } from '@/features/live-queries/useLiveQuery';
import { useCurrentSession } from '@/app/AuthGate';
import { Avatar } from '@/shared/ui/Avatar';
import '../styles/timeline-insights.css';

/** Right rail: "What's happening" (trends) + "Who to follow" + peer-to-peer status (React version of the insights markup) */
export function TimelineInsights() {
  const { profile } = useCurrentSession();
  const { data: trends } = useLiveQuery({ name: 'trends', limit: 4 });
  const { data: people } = useLiveQuery(profile ? { name: 'suggestedUsers', excludeIds: [profile.id], limit: 3 } : null);

  return (
    <aside className="timeline-insights-container" aria-label="Timeline insights">
      <section className="insights-card" aria-labelledby="insights-happening">
        <h2 className="insights-title" id="insights-happening">What’s happening</h2>
        <ul className="insights-list">
          {(trends ?? []).map((trend) => (
            <li key={trend.id}>
              <Link className="insights-item" to={`/explore?q=${encodeURIComponent(trend.label)}`}>
                <span className="sidebar-meta">{trend.isTrending ? 'Trending' : 'Popular'}</span>
                <strong>{trend.label}</strong>
                <span className="sidebar-meta">{trend.postCount} {trend.postCount === 1 ? 'post' : 'posts'}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link className="insights-more-link" to="/explore">Show more</Link>
      </section>

      <section className="insights-card" aria-labelledby="insights-follow">
        <h2 className="insights-title" id="insights-follow">Who to follow</h2>
        <ul className="insights-list">
          {(people ?? []).map((user) => (
            <li key={user.id} className="insights-person">
              <Link className="insights-person-link" to={`/profile/${encodeURIComponent(user.handle)}`}>
                <Avatar user={user} size={40} />
                <span className="insights-person-text">
                  <strong>{user.displayName}</strong>
                  <span className="tweet-owner-handle">@{user.handle}</span>
                </span>
              </Link>
              <FollowButton user={user} />
            </li>
          ))}
        </ul>
        <Link className="insights-more-link" to="/explore">Show more</Link>
      </section>

      <MeshStatusCard />
    </aside>
  );
}

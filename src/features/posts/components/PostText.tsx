import { Link } from 'react-router-dom';

import { segmentText } from '@/shared/lib/textParsing';

/** Renders post text with links, #hashtags and @mentions as elements (never as raw HTML) */
export function PostText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={className} dir="auto">
      {segmentText(text).map((segment, index) => {
        switch (segment.kind) {
        case 'url':
          return (
            <a key={index} href={segment.value} target="_blank" rel="noopener noreferrer nofollow" className="post-link">
              {segment.value}
            </a>
          );
        case 'hashtag':
          return (
            <Link key={index} to={`/explore?q=${encodeURIComponent(segment.value)}`} className="post-link">
              {segment.value}
            </Link>
          );
        case 'mention':
          return (
            <Link key={index} to={`/profile/${encodeURIComponent(segment.handle)}`} className="post-link mention">
              {segment.value}
            </Link>
          );
        default:
          return <span key={index}>{segment.value}</span>;
        }
      })}
    </p>
  );
}

import { Link, useHistory } from 'react-router-dom';

import { PostText } from './PostText';
import { useCreatePost } from '../hooks/useCreatePost';
import { useRealtimeValue } from '@/features/realtime/hooks/useRealtimeValue';
import { useSocialActions } from '@/features/realtime/hooks/useSocialActions';
import { useCurrentSession } from '@/app/AuthGate';
import { Avatar } from '@/shared/ui/Avatar';
import { useModals } from '@/shared/ui/useModals';
import { useToast } from '@/shared/ui/Toasts';
import { longTimestamp, shortRelativeTime } from '@/shared/lib/time';

import type { MouseEvent } from 'react';
import type { FeedPost } from '@/features/live-queries/types';
import type { Post } from '@/shared/types/domain';

export const postPath = (post: Pick<Post, 'slug' | 'author' | 'authorId'>) =>
  `/status/@${encodeURIComponent(post.author?.handle ?? post.authorId)}/${encodeURIComponent(post.slug)}`;

const ReplyIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z" /></svg>
);
const RepostIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z" /></svg>
);
const LikeIcon = ({ filled }: { filled: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {filled
      ? <path d="M20.884 13.19c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z" />
      : <path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z" />}
  </svg>
);

type PostItemProps = {
  post: FeedPost;
  /** draws the thread connector lines (replies above/below in a thread view) */
  connectAbove?: boolean;
  connectBelow?: boolean;
  focused?: boolean;
};

/**
 * @INFO: One post (React version of the tweet-box markup). Like counts are live CRDT values
 * (peer-to-peer); the server's count is shown until a peer has reacted.
 */
export function PostItem({ post, connectAbove = false, connectBelow = false, focused = false }: PostItemProps) {
  const history = useHistory();
  const { openModal } = useModals();
  const { profile } = useCurrentSession();
  const social = useSocialActions();
  const createPost = useCreatePost();
  const toast = useToast();

  const isPlainRepost = Boolean(post.repostOf) && !post.content;
  const shown: Post = isPlainRepost ? post.repostOf! : post;
  const author = shown.author;
  const handle = author?.handle ?? 'unknown';
  const path = postPath(shown);

  const likes = useRealtimeValue({ type: 'reactions', postId: shown.id, kind: 'fav' });
  const likeCount = likes?.known ? likes.count : shown.serverReactionCount;
  const liked = likes?.reactedByMe ?? false;

  const openThread = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (focused || target.closest('a, button, [role="button"]') || window.getSelection()?.toString()) return;
    history.push(path);
  };

  const toggleLike = () => {
    if (!profile) return;
    void social.react({ id: shown.id, authorId: shown.authorId, preview: shown.content?.slice(0, 120) ?? null }, 'fav', !liked);
  };

  const repost = () => {
    createPost.mutate({ content: null, repostOfId: shown.id });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      toast('Link copied', 'success');
    } catch {
      toast('Could not copy the link', 'error');
    }
  };

  const classes = ['display-flex', 'flex-gap-[x12]', 'tweet-box', connectAbove && 'is-reply', connectBelow && 'has-reply', focused && 'is-focused']
    .filter(Boolean).join(' ');

  return (
    <article className="tweet-item" aria-label={`Post by ${author?.displayName ?? handle}`}>
      {isPlainRepost ? (
        <p className="tweet-repost-label">
          <RepostIcon /> <Link to={`/profile/${encodeURIComponent(post.author?.handle ?? '')}`}>{post.author?.displayName ?? 'Someone'}</Link> reposted
        </p>
      ) : null}

      <div className={classes} onClick={openThread}>
        <div className="display-flex flex-spaced-centric position-relative avatar-photo-box-wrapper">
          <div className="position-relative avatar-photo-box">
            {author ? <Avatar user={author} size={48} /> : null}
          </div>
        </div>

        <div className="tweet-box-content">
          <div className="display-flex flex-spaced-between flex-aligned-center flex-gap-[x6] meta">
            <div className="text-clamped-exact tweet-box-bio">
              <span className="tweet-owner-name">
                <Link to={`/profile/${encodeURIComponent(handle)}`}>{author?.displayName ?? handle}</Link>
              </span>{' '}
              <span className="tweet-owner-handle">@{handle}</span> ·{' '}
              <Link to={path} className="tweet-owner-tweeted-since">
                <time dateTime={shown.createdAt} title={longTimestamp(shown.createdAt)}>{shortRelativeTime(shown.createdAt)}</time>
              </Link>
            </div>

            <div className="flex-gap-[x6] tweet-box-options">
              <button type="button" className="icon-button tweet-box-menu" aria-label="Copy link to post" onClick={copyLink}>
                <span aria-hidden="true">&hellip;</span>
              </button>
            </div>
          </div>

          {shown.content ? (
            <div lang="en" className="tweet-box-text">
              <PostText text={shown.content} className={focused ? 'tweet-text-focused' : 'text-clamped-normal mask-overflow lines-[x5]'} />
            </div>
          ) : null}

          {post.quoteOf ? (
            <Link to={postPath(post.quoteOf)} className="tweet-quote">
              <span className="tweet-quote-author">{post.quoteOf.author?.displayName} <span className="tweet-owner-handle">@{post.quoteOf.author?.handle}</span></span>
              <span className="tweet-quote-text">{post.quoteOf.content}</span>
            </Link>
          ) : null}

          <div className="display-flex flex-gap-[x60] tweet-box-actions">
            <button
              type="button"
              className="box-action box-action-replies"
              aria-label={`Reply to @${handle}`}
              onClick={() => openModal('compose-post', { replyTo: { postId: shown.id, authorId: shown.authorId, handle } })}
            >
              <ReplyIcon />
            </button>
            <button
              type="button"
              className="box-action box-action-retweets"
              aria-label="Repost"
              disabled={createPost.isPending}
              onClick={repost}
            >
              <RepostIcon />
            </button>
            <button
              type="button"
              className="box-action box-action-likes"
              aria-pressed={liked}
              aria-label={`${liked ? 'Unlike' : 'Like'} (${likeCount} ${likeCount === 1 ? 'like' : 'likes'})`}
              data-active={liked || undefined}
              onClick={toggleLike}
            >
              <LikeIcon filled={liked} />
              <strong aria-hidden="true">{likeCount > 0 ? likeCount : ''}</strong>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

import { useRef, useState } from 'react';

import { RichTextEditor } from '../editor/RichTextEditor';
import { CharacterCounter } from './CharacterCounter';
import { useCreatePost } from '../hooks/useCreatePost';
import { useCurrentSession } from '@/app/AuthGate';
import { Avatar } from '@/shared/ui/Avatar';
import { Button } from '@/shared/ui/Button';
import { MAX_POST_CHARACTERS } from '@/shared/config/constants';

import type { RichTextEditorRef } from '../editor/RichTextEditor';

/* @INFO: typing may run a little past the limit (shown in red) so users can edit down, but never further */
const OVERFLOW_ALLOWANCE = 10;

type PostComposerProps = {
  placeholder?: string;
  replyTo?: { postId: string; authorId: string; handle: string } | null;
  communityId?: string | null;
  autoFocus?: boolean;
  onPosted?: () => void;
};

export function PostComposer({ placeholder = "What's happening?", replyTo = null, communityId = null, autoFocus = false, onPosted }: PostComposerProps) {
  const { profile } = useCurrentSession();
  const editorRef = useRef<RichTextEditorRef>(null);
  const [text, setText] = useState('');
  const createPost = useCreatePost();

  /* @INFO: counts every character the server counts (links and hashtags included), matching the 280 limit */
  const length = text.trim().length === 0 ? 0 : text.length;
  const isOverLimit = length > MAX_POST_CHARACTERS;
  const canPost = length > 0 && !isOverLimit && !createPost.isPending;

  const submit = () => {
    if (!canPost) return;
    createPost.mutate(
      {
        content: text.trim(),
        replyToId: replyTo?.postId ?? null,
        replyToAuthorId: replyTo?.authorId ?? null,
        communityId,
      },
      {
        onSuccess: () => {
          editorRef.current?.reset();
          onPosted?.();
        },
      }
    );
  };

  if (!profile) return null;

  return (
    <form
      className="post-composer"
      aria-label={replyTo ? `Reply to @${replyTo.handle}` : 'New post'}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          submit();
        }
      }}
    >
      <Avatar user={profile} size={44} />
      <div className="post-composer-body">
        {replyTo ? <p className="post-composer-context">Replying to <span className="handle">@{replyTo.handle}</span></p> : null}
        <RichTextEditor
          ref={editorRef}
          placeholder={replyTo ? 'Post your reply' : placeholder}
          maxInputLength={MAX_POST_CHARACTERS + OVERFLOW_ALLOWANCE}
          onTextChange={setText}
          autoFocus={autoFocus}
        />
        <div data-media-post-controls>
          <CharacterCounter count={length} max={MAX_POST_CHARACTERS} />
          <Button type="submit" disabled={!canPost} isLoading={createPost.isPending}>
            {replyTo ? 'Reply' : 'Post'}
          </Button>
        </div>
      </div>
    </form>
  );
}

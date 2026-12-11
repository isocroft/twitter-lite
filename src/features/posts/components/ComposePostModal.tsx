import { Modal } from '@/shared/ui/Modal';
import { PostComposer } from './PostComposer';

type ComposePostModalProps = {
  open: boolean;
  onClose: () => void;
  replyTo?: { postId: string; authorId: string; handle: string } | null;
  communityId?: string | null;
};

export function ComposePostModal({ open, onClose, replyTo = null, communityId = null }: ComposePostModalProps) {
  return (
    <Modal open={open} onOpenChange={(next) => !next && onClose()} title={replyTo ? `Reply to @${replyTo.handle}` : 'New post'}>
      <PostComposer replyTo={replyTo} communityId={communityId} autoFocus onPosted={onClose} />
    </Modal>
  );
}

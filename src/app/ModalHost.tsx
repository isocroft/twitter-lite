import { ComposePostModal } from '@/features/posts/components/ComposePostModal';
import { CreateCommunityModal } from '@/features/communities/components/CreateCommunityModal';
import { ConfirmLogoutModal } from '@/features/auth/components/ConfirmLogoutModal';
import { NewMessageModal } from '@/features/messages/components/NewMessageModal';
import { useActiveModal, useModals } from '@/shared/ui/useModals';

/**
 * @INFO: Renders whichever modal was requested on the event bus (`useModals().openModal(...)`),
 * so any component can open a modal without prop drilling or a shared parent.
 */
export function ModalHost() {
  const active = useActiveModal();
  const { closeModal } = useModals();
  const props = active?.props ?? {};

  return (
    <>
      <ComposePostModal
        open={active?.name === 'compose-post'}
        onClose={closeModal}
        replyTo={(props.replyTo as { postId: string; authorId: string; handle: string } | undefined) ?? null}
        communityId={(props.communityId as string | undefined) ?? null}
      />
      <CreateCommunityModal open={active?.name === 'create-community'} onClose={closeModal} />
      <ConfirmLogoutModal open={active?.name === 'confirm-logout'} onClose={closeModal} />
      <NewMessageModal open={active?.name === 'new-message'} onClose={closeModal} />
    </>
  );
}

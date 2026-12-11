import { useLogout } from '../hooks/useAuthMutations';
import { Modal } from '@/shared/ui/Modal';
import { Button } from '@/shared/ui/Button';

/** "Log out?" confirmation. Logging out also stops the realtime layer (RealtimeProvider sees the user go away). */
export function ConfirmLogoutModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const logout = useLogout();

  return (
    <Modal open={open} onOpenChange={(next) => !next && onClose()} title="Log out of Twitter-lite?" size="small"
      description="You can always log back in at any time. Your local data stays on this device.">
      <div className="modal-actions">
        <Button variant="primary" size="large" isLoading={logout.isPending} onClick={() => logout.mutate()}>Log out</Button>
        <Button variant="secondary" size="large" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}

/** Plain logout button (used on your own profile page, reachable on every screen size) */
export function LogoutButton() {
  const logout = useLogout();
  return (
    <Button variant="secondary" isLoading={logout.isPending} onClick={() => logout.mutate()}>Log out</Button>
  );
}

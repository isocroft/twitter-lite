import { useState } from 'react';
import { useHistory } from 'react-router-dom';

import { useCreateCommunity } from '../hooks/useCommunityMutations';
import { FormErrors } from '@/features/auth/components/AuthLayout';
import { serverMessages } from '@/features/auth/lib/serverMessages';
import { Modal } from '@/shared/ui/Modal';
import { TextField } from '@/shared/ui/TextField';
import { Button } from '@/shared/ui/Button';

import type { CommunityAccess } from '@/shared/types/domain';

export function CreateCommunityModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [access, setAccess] = useState<CommunityAccess>('open');
  const history = useHistory();
  const createCommunity = useCreateCommunity();
  const nameError = name && (name.trim().length < 3 || name.trim().length > 100) ? 'Use 3-100 characters' : null;

  const close = () => {
    setName('');
    setAccess('open');
    createCommunity.reset();
    onClose();
  };

  return (
    <Modal open={open} onOpenChange={(next) => !next && close()} title="Create a community">
      <form
        className="stack-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (nameError || !name.trim()) return;
          createCommunity.mutate({ name: name.trim(), access }, {
            onSuccess: (community) => {
              close();
              history.push(`/communities/${encodeURIComponent(community.id)}`);
            },
          });
        }}
      >
        <FormErrors messages={serverMessages(createCommunity.error)} />
        <TextField label="Name" name="community-name" required value={name} onValueChange={setName} error={nameError} maxLength={100} />
        <fieldset className="radio-group">
          <legend>Who can join?</legend>
          <label>
            <input type="radio" name="community-access" value="open" checked={access === 'open'} onChange={() => setAccess('open')} />
            Anyone
          </label>
          <label>
            <input type="radio" name="community-access" value="invite-only" checked={access === 'invite-only'} onChange={() => setAccess('invite-only')} />
            Invited people only
          </label>
        </fieldset>
        <div className="modal-actions">
          <Button type="submit" size="large" isLoading={createCommunity.isPending} disabled={!name.trim() || Boolean(nameError)}>Create</Button>
          <Button variant="secondary" size="large" onClick={close}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}

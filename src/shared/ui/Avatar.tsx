import { useState } from 'react';

import type { UserSummary } from '../types/domain';

const PALETTE = ['#1d4ed8', '#0f766e', '#7c3aed', '#b45309', '#be123c', '#4d7c0f'];

const colorFor = (seed: string) => PALETTE[[...seed].reduce((sum, character) => sum + character.charCodeAt(0), 0) % PALETTE.length];

/**
 * @INFO: Profile photo with an initials fallback (no `src="/"` placeholder requests).
 * Decorative by default: the user's name is always printed next to it.
 */
export function Avatar({ user, size = 40 }: { user: Pick<UserSummary, 'displayName' | 'avatarUrl' | 'handle'>; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = user.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || user.handle.slice(0, 1).toUpperCase();

  return (
    <span className="avatar" style={{ width: size, height: size }} aria-hidden="true">
      {user.avatarUrl && !failed ? (
        <img className="avatar-img" src={user.avatarUrl} alt="" width={size} height={size} onError={() => setFailed(true)} />
      ) : (
        <span className="avatar-initials" style={{ background: colorFor(user.handle), fontSize: size * 0.4 }}>{initials}</span>
      )}
    </span>
  );
}

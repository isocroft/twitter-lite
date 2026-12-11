import { useEffect } from 'react';
import { useHistory } from 'react-router-dom';

import type { ReactNode } from 'react';

/** Sticky page title (also sets the document title; unread counts are prepended by `useDocumentTitleBadge`) */
export function PageHeader({ title, showBack = false, actions }: { title: string; showBack?: boolean; actions?: ReactNode }) {
  const history = useHistory();

  useEffect(() => {
    document.documentElement.dataset.pageTitle = title;
    document.dispatchEvent(new Event('page-title-change'));
  }, [title]);

  return (
    <header className="page-header">
      {showBack ? (
        <button type="button" className="icon-button" aria-label="Back" onClick={() => history.goBack()}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7.414 13l5.043 5.04-1.414 1.42L3.586 12l7.457-7.46 1.414 1.42L7.414 11H21v2H7.414z" /></svg>
        </button>
      ) : null}
      <h1 className="page-title">{title}</h1>
      {actions ? <div className="page-header-actions">{actions}</div> : null}
    </header>
  );
}

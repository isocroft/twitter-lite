import { useEffect } from 'react';

import type { ReactNode } from 'react';
import '../styles/auth.css';

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} / Twitter-lite`;
  }, [title]);

  return (
    <main className="auth-layout">
      <div className="auth-card">
        <svg className="auth-logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" />
          <path d="M9 11h14M16 11v12M20 18l3-3" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        </svg>
        <h1 className="auth-title">{title}</h1>
        {subtitle ? <p className="auth-subtitle">{subtitle}</p> : null}
        {children}
        {footer ? <div className="auth-footer">{footer}</div> : null}
      </div>
    </main>
  );
}

/** Server messages may be a string or a list (validation errors) */
export function FormErrors({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null;
  return (
    <div className="form-errors" role="alert">
      {messages.length === 1 ? <p>{messages[0]}</p> : <ul>{messages.map((message) => <li key={message}>{message}</li>)}</ul>}
    </div>
  );
}

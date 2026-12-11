import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { AuthLayout, FormErrors } from '../components/AuthLayout';
import { useResetPassword } from '../hooks/useAuthMutations';
import { serverMessages } from '../lib/serverMessages';
import { TextField } from '@/shared/ui/TextField';
import { Button } from '@/shared/ui/Button';
import { LOGIN_PATHNAME } from '@/shared/config/constants';

export function ResetPasswordPage() {
  const { search } = useLocation();
  const token = new URLSearchParams(search).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState(false);
  const resetPassword = useResetPassword();

  const localError = touched
    ? password.length < 8 ? 'Use at least 8 characters' : confirm !== password ? "Passwords don't match" : null
    : null;

  if (!token) {
    return (
      <AuthLayout title="Reset link missing" footer={<p><Link to="/forgot-password">Request a new link</Link></p>}>
        <p>This page needs the link from your reset email.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password" footer={<p><Link to={LOGIN_PATHNAME}>Back to log in</Link></p>}>
      {resetPassword.isSuccess ? (
        <div className="auth-success" role="status">
          <p>Your password was changed.</p>
          <Link className="button button--primary button--large" to={LOGIN_PATHNAME}>Log in</Link>
        </div>
      ) : (
        <form
          className="auth-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setTouched(true);
            if (password.length < 8 || confirm !== password) return;
            resetPassword.mutate({ token, new_password: password });
          }}
        >
          <FormErrors messages={serverMessages(resetPassword.error)} />
          <TextField label="New password" name="new_password" type="password" autoComplete="new-password" hint="At least 8 characters" required value={password} onValueChange={setPassword} error={localError && localError.startsWith('Use') ? localError : null} />
          <TextField label="Confirm new password" name="confirm_password" type="password" autoComplete="new-password" required value={confirm} onValueChange={setConfirm} error={localError && !localError.startsWith('Use') ? localError : null} />
          <Button type="submit" size="large" isLoading={resetPassword.isPending}>Reset password</Button>
        </form>
      )}
    </AuthLayout>
  );
}

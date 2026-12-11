import { useState } from 'react';
import { Link } from 'react-router-dom';

import { AuthLayout, FormErrors } from '../components/AuthLayout';
import { useForgotPassword } from '../hooks/useAuthMutations';
import { serverMessages } from '../lib/serverMessages';
import { TextField } from '@/shared/ui/TextField';
import { Button } from '@/shared/ui/Button';
import { isApiMocked } from '@/shared/api/axiosPoweredClient';
import { LOGIN_PATHNAME } from '@/shared/config/constants';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const forgotPassword = useForgotPassword();

  return (
    <AuthLayout
      title="Find your account"
      subtitle="Enter the email linked to your account and we'll send you a link to reset your password."
      footer={<p><Link to={LOGIN_PATHNAME}>Back to log in</Link></p>}
    >
      {forgotPassword.isSuccess ? (
        <div className="auth-success" role="status">
          <p>If an account exists for <strong>{email}</strong>, a reset link is on its way.</p>
          {isApiMocked ? <p className="auth-hint">Offline demo: the link is printed in the browser console.</p> : null}
        </div>
      ) : (
        <form
          className="auth-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            forgotPassword.mutate({ email: email.trim() });
          }}
        >
          <FormErrors messages={serverMessages(forgotPassword.error)} />
          <TextField label="Email" name="email" type="email" autoComplete="email" required value={email} onValueChange={setEmail} />
          <Button type="submit" size="large" isLoading={forgotPassword.isPending} disabled={!email}>Send reset link</Button>
        </form>
      )}
    </AuthLayout>
  );
}

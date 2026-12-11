import { useState } from 'react';
import { Link } from 'react-router-dom';

import { AuthLayout, FormErrors } from '../components/AuthLayout';
import { useAuthLogin } from '../hooks/useAuthMutations';
import { serverMessages } from '../lib/serverMessages';
import { TextField } from '@/shared/ui/TextField';
import { Button } from '@/shared/ui/Button';
import { isApiMocked } from '@/shared/api/axiosPoweredClient';
import { MOCK_DEFAULT_PASSWORD } from '@/shared/api/mock/seedData';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { login, isLoading, isWaitingForAuthCheck, error } = useAuthLogin();

  return (
    <AuthLayout
      title="Log in to Twitter-lite"
      footer={<p>Don't have an account? <Link to="/register">Sign up</Link></p>}
    >
      {isApiMocked ? (
        <p className="auth-hint">
          Offline demo: try <strong>tabbi@yahoo.com</strong> with password <strong>{MOCK_DEFAULT_PASSWORD}</strong>, or register.
        </p>
      ) : null}

      <form
        className="auth-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          login({ email: email.trim(), password });
        }}
      >
        <FormErrors messages={serverMessages(error)} />
        <TextField label="Email" name="email" type="email" autoComplete="email" required value={email} onValueChange={setEmail} />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required value={password} onValueChange={setPassword} />
        <Button type="submit" size="large" isLoading={isLoading || isWaitingForAuthCheck} disabled={!email || !password}>
          Log in
        </Button>
        <Link className="auth-link" to="/forgot-password">Forgot password?</Link>
      </form>
    </AuthLayout>
  );
}

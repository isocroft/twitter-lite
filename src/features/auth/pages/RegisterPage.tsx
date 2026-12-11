import { useState } from 'react';
import { Link, useHistory } from 'react-router-dom';

import { AuthLayout, FormErrors } from '../components/AuthLayout';
import { useRegister } from '../hooks/useAuthMutations';
import { serverMessages } from '../lib/serverMessages';
import { ingestLocalChange } from '@/features/live-queries/client';
import { TextField } from '@/shared/ui/TextField';
import { Button } from '@/shared/ui/Button';
import { useToast } from '@/shared/ui/Toasts';
import { LOGIN_PATHNAME } from '@/shared/config/constants';

import type { TUser } from '@/shared/types/models';

type FormState = { firstName: string; lastName: string; handle: string; email: string; password: string; confirm: string; dateOfBirth: string };

const initialState: FormState = { firstName: '', lastName: '', handle: '', email: '', password: '', confirm: '', dateOfBirth: '' };

function validate(form: FormState): Partial<Record<keyof FormState, string>> {
  const errors: Partial<Record<keyof FormState, string>> = {};
  if (!form.firstName.trim()) errors.firstName = 'Enter your first name';
  if (!form.lastName.trim()) errors.lastName = 'Enter your last name';
  if (!/^\w{1,30}$/.test(form.handle.replace(/^@/, ''))) errors.handle = 'Use 1-30 letters, numbers or underscores';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'Enter a valid email address';
  if (form.password.length < 8) errors.password = 'Use at least 8 characters';
  if (form.confirm !== form.password) errors.confirm = "Passwords don't match";
  if (!form.dateOfBirth) errors.dateOfBirth = 'Enter your date of birth';
  return errors;
}

export function RegisterPage() {
  const history = useHistory();
  const toast = useToast();
  const register = useRegister();
  const [form, setForm] = useState<FormState>(initialState);
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted ? validate(form) : {};

  const field = (key: keyof FormState) => ({
    name: key,
    value: form[key],
    onValueChange: (value: string) => setForm((previous) => ({ ...previous, [key]: value })),
    error: errors[key] ?? null,
  });

  return (
    <AuthLayout title="Create your account" footer={<p>Already have an account? <Link to={LOGIN_PATHNAME}>Log in</Link></p>}>
      <form
        className="auth-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (Object.keys(validate(form)).length > 0) return;

          register.mutate(
            {
              first_name: form.firstName.trim(),
              last_name: form.lastName.trim(),
              handle: form.handle.trim().replace(/^@/, ''),
              email: form.email.trim(),
              password: form.password,
              date_of_birth: form.dateOfBirth,
            },
            {
              onSuccess: async (response) => {
                const created = (response.data as { user?: TUser } | undefined)?.user;
                if (created) {
                  /* @INFO: make the new account visible to the read side (local live queries) */
                  await ingestLocalChange({ type: 'user', user: created });
                }
                toast('Account created - you can log in now', 'success');
                history.push(LOGIN_PATHNAME);
              },
            }
          );
        }}
      >
        <FormErrors messages={serverMessages(register.error)} />
        <div className="auth-form-row">
          <TextField label="First name" autoComplete="given-name" required {...field('firstName')} />
          <TextField label="Last name" autoComplete="family-name" required {...field('lastName')} />
        </div>
        <TextField label="Handle" autoComplete="username" hint="This is your @name" required {...field('handle')} />
        <TextField label="Email" type="email" autoComplete="email" required {...field('email')} />
        <TextField label="Date of birth" type="date" autoComplete="bday" required {...field('dateOfBirth')} />
        <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" required {...field('password')} />
        <TextField label="Confirm password" type="password" autoComplete="new-password" required {...field('confirm')} />
        <Button type="submit" size="large" isLoading={register.isPending}>Sign up</Button>
      </form>
    </AuthLayout>
  );
}

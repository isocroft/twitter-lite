import { Field } from '@base-ui/react/field';

import type { ChangeEvent, InputHTMLAttributes } from 'react';

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: string;
  name: string;
  value: string;
  onValueChange: (value: string) => void;
  error?: string | null;
  hint?: string;
};

/** @INFO: Labelled input with hint + error message wired to the input (Base UI Field) */
export function TextField({ label, name, value, onValueChange, error, hint, ...inputProps }: TextFieldProps) {
  return (
    <Field.Root className="text-field" name={name} invalid={Boolean(error)}>
      <Field.Label className="text-field-label">{label}</Field.Label>
      <Field.Control
        className="text-field-input"
        value={value}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onValueChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        {...inputProps}
      />
      {hint ? <Field.Description className="text-field-hint">{hint}</Field.Description> : null}
      {error ? <p className="text-field-error" role="alert">{error}</p> : null}
    </Field.Root>
  );
}

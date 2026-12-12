import { useState } from 'react';

/**
 * Shared submit flow for the auth forms: validate locally, call `action`,
 * and map an ApiError to field errors (from `details`) or one form-level message.
 * On success the page redirects (it watches the auth state), so nothing is reset.
 */
export function useAuthForm(validate, action) {
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(values) {
    const errors = validate(values);
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await action(values);
    } catch (error) {
      setFieldErrors(error.details ?? {});
      setFormError(error.details ? '' : error.message);
      setSubmitting(false);
    }
  }

  return { fieldErrors, formError, submitting, submit };
}

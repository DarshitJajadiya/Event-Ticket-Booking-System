import { useState } from 'react';
import { useToast } from '../toast/ToastContext';

/**
 * Shared submit flow for the auth and account forms: validate locally, call
 * `action`, and on failure show the server's field errors (from `details`) next
 * to their fields, or its message as an error toast.
 *
 * @returns submit(values) resolves to true when `action` succeeded
 */
export function useAuthForm(validate, action) {
  const toast = useToast();
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  async function submit(values) {
    const errors = validate(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return false;

    setSubmitting(true);
    try {
      await action(values);
      return true;
    } catch (error) {
      setFieldErrors(error.details ?? {});
      if (!error.details) toast.error(error.message);
      return false;
    } finally {
      // Harmless when a successful sign-in has already moved to another page.
      setSubmitting(false);
    }
  }

  return { fieldErrors, submitting, submit };
}

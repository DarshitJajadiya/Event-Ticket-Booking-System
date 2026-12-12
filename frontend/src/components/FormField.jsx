import { useId } from 'react';

/**
 * Labelled input (or select, with as="select") whose error or hint is linked via
 * aria-describedby, so screen readers announce it with the field.
 */
export default function FormField({ label, error, hint, className = '', as: Control = 'input', ...inputProps }) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error || hint;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <Control
        id={id}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={message ? messageId : undefined}
        className={`block min-h-11 w-full rounded-lg border bg-white px-3 text-base text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:outline-none focus:ring-2 sm:text-sm ${
          error
            ? 'border-accent-500 focus:border-accent-500 focus:ring-accent-400/30'
            : 'border-slate-300 focus:border-brand-500 focus:ring-brand-500/25'
        }`}
        {...inputProps}
      />
      {message && (
        <p id={messageId} className={`mt-1.5 text-sm ${error ? 'text-accent-500' : 'text-slate-500'}`}>
          {message}
        </p>
      )}
    </div>
  );
}

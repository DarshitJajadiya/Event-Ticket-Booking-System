/** An error message announced to screen readers as soon as it appears. */
export default function Alert({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg border border-accent-400/40 bg-accent-400/10 px-4 py-3 text-sm text-accent-500">
      {children}
    </p>
  );
}

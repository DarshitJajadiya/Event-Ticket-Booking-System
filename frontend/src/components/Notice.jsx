/** A success message, announced politely to screen readers. */
export default function Notice({ children }) {
  if (!children) return null;
  return (
    <p role="status" className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
      {children}
    </p>
  );
}

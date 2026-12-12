/** Full-area spinner with a live status message. */
export default function LoadingScreen({ message = 'Loading…' }) {
  return (
    <div role="status" className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-slate-500">
      <span className="size-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" aria-hidden="true" />
      <span className="text-sm">{message}</span>
    </div>
  );
}

/** Calendar-style month/day tile. Decorative: the full date is always shown as text too. */
export default function DateTile({ iso, className = '' }) {
  const date = new Date(iso);
  return (
    <div className={`shrink-0 rounded-xl bg-white px-3 py-1.5 text-center leading-tight shadow-sm ${className}`} aria-hidden="true">
      <span className="block text-xs font-semibold uppercase text-accent-500">
        {date.toLocaleString('en-IN', { month: 'short' })}
      </span>
      <span className="block text-xl font-bold text-slate-900">{date.getDate()}</span>
    </div>
  );
}

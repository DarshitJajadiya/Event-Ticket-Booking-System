/**
 * A row of headline figures. Each label (dt) is followed by its value (dd).
 * With `label`, the tiles form a named region, so they can be found as a whole.
 */
export default function StatTiles({ stats, label, className = '' }) {
  return (
    <section aria-label={label} className={className}>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([name, value]) => (
          <div key={name} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <dt className="text-sm font-medium text-slate-500">{name}</dt>
            <dd className="mt-1 text-2xl font-bold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

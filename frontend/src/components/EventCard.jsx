import Button from './Button';
import { formatCategory, formatEventDate, formatPrice, formatSeatsLeft, hasStarted } from '../events/format';

/** A colour per category, so the grid is easy to scan. */
const CATEGORY_STYLES = {
  concert: 'from-fuchsia-500 to-brand-600',
  conference: 'from-sky-500 to-brand-700',
  sports: 'from-emerald-500 to-teal-700',
  theatre: 'from-amber-500 to-accent-500',
  comedy: 'from-yellow-400 to-orange-500',
  workshop: 'from-cyan-500 to-sky-700',
  other: 'from-slate-500 to-slate-700',
};

const LOW_SEATS = 10;

export default function EventCard({ event, onBook }) {
  const soldOut = event.seatsAvailable === 0;
  const started = hasStarted(event);
  const start = new Date(event.startsAt);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className={`relative flex h-28 items-end justify-between bg-gradient-to-br p-4 ${CATEGORY_STYLES[event.category] ?? CATEGORY_STYLES.other}`}>
        <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-800">
          {formatCategory(event.category)}
        </span>
        <div className="rounded-xl bg-white px-3 py-1.5 text-center leading-tight shadow-sm" aria-hidden="true">
          <span className="block text-xs font-semibold uppercase text-accent-500">
            {start.toLocaleString('en-IN', { month: 'short' })}
          </span>
          <span className="block text-xl font-bold text-slate-900">{start.getDate()}</span>
        </div>
        {(soldOut || started) && (
          <span className="absolute top-3 left-3 rounded-full bg-slate-900/85 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white">
            {started ? 'Started' : 'Sold out'}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h2 className="text-lg font-semibold leading-snug text-slate-900">{event.name}</h2>
        <dl className="mt-2 space-y-1 text-sm text-slate-600">
          <div>
            <dt className="sr-only">Date</dt>
            <dd>
              <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
            </dd>
          </div>
          <div>
            <dt className="sr-only">Venue</dt>
            <dd>{event.venue}</dd>
          </div>
        </dl>

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <p className="text-lg font-bold text-slate-900">{formatPrice(event.ticketPrice)}</p>
            {!soldOut && (
              <p className={`text-xs font-medium ${event.seatsAvailable <= LOW_SEATS ? 'text-accent-500' : 'text-slate-500'}`}>
                {formatSeatsLeft(event.seatsAvailable)}
              </p>
            )}
          </div>
          <Button
            aria-label={`Book tickets for ${event.name}`}
            disabled={soldOut || started}
            onClick={() => onBook(event)}
          >
            {soldOut || started ? 'Unavailable' : 'Book'}
          </Button>
        </div>
      </div>
    </article>
  );
}

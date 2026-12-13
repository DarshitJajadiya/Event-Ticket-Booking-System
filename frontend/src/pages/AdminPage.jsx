import { useState } from 'react';
import { Link } from 'react-router';
import { useApiQuery } from '../api/useApiQuery';
import Button from '../components/Button';
import { buttonClass } from '../components/buttonStyles';
import ErrorState from '../components/ErrorState';
import LoadingScreen from '../components/LoadingScreen';
import DeleteEventDialog from '../components/admin/DeleteEventDialog';
import EventFormDialog from '../components/admin/EventFormDialog';
import StatTiles from '../components/admin/StatTiles';
import { cell, row, table, tbody, thead } from '../components/admin/tableStyles';
import { formatCategory, formatCount, formatEventSchedule, formatMoney, formatPrice } from '../events/format';
import { useToast } from '../toast/ToastContext';

const PERIODS = [
  { value: 'upcoming', label: 'Upcoming', empty: 'No upcoming events', hint: 'Create one to open bookings.' },
  { value: 'past', label: 'Past', empty: 'No past events', hint: 'Events move here once they start.' },
];

/** A new event has sold nothing yet; the create response carries no sales figures. */
const NO_SALES = { ticketsSold: 0, confirmedBookings: 0, revenue: 0 };

const bySoonest = (a, b) => new Date(a.startsAt) - new Date(b.startsAt);

export default function AdminPage() {
  const [period, setPeriod] = useState('upcoming');
  const { status, data, error, reload, setData } = useApiQuery(`/admin/events?when=${period}`);
  const summary = useApiQuery('/admin/summary');
  const [dialog, setDialog] = useState(null); // { type: 'create' | 'edit' | 'delete', event? }
  const toast = useToast();

  const events = data?.events ?? [];
  const current = PERIODS.find((p) => p.value === period);
  // Past events are a record: they can be looked at, not changed.
  const editable = period === 'upcoming';

  /** Applies a change to the list, closes the dialog and confirms it with a toast. */
  function finish(change, message) {
    setData((loaded) => ({ events: change(loaded.events).sort(bySoonest) }));
    setDialog(null);
    toast.success(message);
  }

  function handleCreated(saved) {
    const message = `${saved.name} created`;
    summary.refresh();
    if (period === 'upcoming') {
      finish((list) => [...list, { ...saved, ...NO_SALES }], message);
    } else {
      // A new event is always upcoming, so show that list, freshly loaded.
      setDialog(null);
      setPeriod('upcoming');
      toast.success(message);
    }
  }

  function handleDeleted(deleted) {
    // Its bookings went with it, so the totals change.
    summary.refresh();
    finish((list) => list.filter((e) => e.id !== deleted.id), `${deleted.name} deleted`);
  }

  // Update responses carry the event only, so keep the sales figures already shown.
  const merge = (saved) => (list) => list.map((e) => (e.id === saved.id ? { ...e, ...saved } : e));
  const close = () => setDialog(null);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Manage events</h1>
          <p className="mt-1 text-slate-600">
            Create, edit and remove upcoming events, track their sales, and see who has booked each one.
          </p>
        </div>
        <Button onClick={() => setDialog({ type: 'create' })} className="sm:self-auto">
          New event
        </Button>
      </div>

      {/* The totals are extra: if they fail to load, the events below still work. */}
      {summary.status === 'ready' && <SummaryTiles summary={summary.data.summary} />}

      <div role="group" aria-label="Show events" className="mt-6 inline-flex rounded-xl bg-slate-100 p-1">
        {PERIODS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={period === value}
            onClick={() => setPeriod(value)}
            className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition ${
              period === value ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {status === 'loading' && <LoadingScreen message="Loading events…" />}

        {status === 'error' && <ErrorState message={error} onRetry={reload} />}

        {status === 'ready' && events.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold text-slate-900">{current.empty}</p>
            <p className="mt-1 text-slate-600">{current.hint}</p>
          </div>
        )}

        {status === 'ready' && events.length > 0 && (
          <table className={table}>
            <thead className={thead}>
              <tr>
                <th scope="col" className="px-4 py-3">Code</th>
                <th scope="col" className="px-4 py-3">Event</th>
                <th scope="col" className="px-4 py-3">When</th>
                <th scope="col" className="px-4 py-3">Price</th>
                <th scope="col" className="px-4 py-3">Sold</th>
                <th scope="col" className="px-4 py-3">Revenue</th>
                <th scope="col" className="px-4 py-3 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {events.map((event) => (
                <tr key={event.id} className={row}>
                  <td data-label="Code" className={cell}>
                    <span className="font-mono text-xs font-semibold text-slate-700">{event.eventCode}</span>
                  </td>
                  <td data-label="Event" className={cell}>
                    <span className="text-right md:text-left">
                      <span className="block font-semibold text-slate-900">{event.name}</span>
                      <span className="block text-slate-500">{event.venue}</span>
                      <span className="block text-xs text-slate-400">{formatCategory(event.category)}</span>
                    </span>
                  </td>
                  <td data-label="When" className={cell}>
                    <time dateTime={event.startsAt} className="text-right md:text-left">
                      {formatEventSchedule(event.startsAt, event.endsAt)}
                    </time>
                  </td>
                  <td data-label="Price" className={cell}>
                    <span>{formatPrice(event.ticketPrice)}</span>
                  </td>
                  <td data-label="Sold" className={cell}>
                    <SalesProgress event={event} />
                  </td>
                  <td data-label="Revenue" className={cell}>
                    <span className="font-medium text-slate-900">{formatMoney(event.revenue)}</span>
                  </td>
                  <td className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 md:mt-0 md:table-cell md:border-0 md:px-4 md:py-3 md:text-right">
                    <div className="flex flex-1 flex-wrap justify-end gap-2">
                      <Link
                        to={`/admin/events/${event.id}`}
                        aria-label={`View bookings for ${event.name}`}
                        className={buttonClass('secondary')}
                      >
                        Bookings
                      </Link>
                      {editable && (
                        <>
                          <Button
                            variant="secondary"
                            aria-label={`Edit ${event.name}`}
                            onClick={() => setDialog({ type: 'edit', event })}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            aria-label={`Delete ${event.name}`}
                            onClick={() => setDialog({ type: 'delete', event })}
                            className="text-accent-500 hover:bg-accent-400/10"
                          >
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {dialog?.type === 'create' && <EventFormDialog onClose={close} onSaved={handleCreated} />}
      {dialog?.type === 'edit' && (
        <EventFormDialog
          event={dialog.event}
          onClose={close}
          onSaved={(saved) => finish(merge(saved), `${saved.name} updated`)}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteEventDialog
          event={dialog.event}
          onClose={close}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}

/** Headline figures across every event; sales count confirmed bookings only. */
function SummaryTiles({ summary }) {
  return (
    <StatTiles
      label="Summary"
      className="mt-6"
      stats={[
        ['Upcoming events', formatCount(summary.upcomingEvents)],
        ['Tickets sold', formatCount(summary.ticketsSold)],
        ['Confirmed bookings', formatCount(summary.confirmedBookings)],
        ['Revenue', formatMoney(summary.revenue)],
      ]}
    />
  );
}

/**
 * Tickets sold of capacity, with a bar. Capacity is not stored: seats go back
 * on sale when a booking is cancelled, so it is always seats left + tickets sold.
 */
function SalesProgress({ event }) {
  const capacity = event.seatsAvailable + event.ticketsSold;
  const percent = capacity === 0 ? 0 : Math.round((event.ticketsSold / capacity) * 100);
  const soldOut = event.seatsAvailable === 0;

  return (
    <span className="flex min-w-28 flex-col items-end gap-1 md:items-start">
      <span className="flex items-center gap-2">
        <span className="font-medium text-slate-900">{`${event.ticketsSold} / ${capacity}`}</span>
        {soldOut && (
          <span className="rounded-full bg-accent-400/10 px-2 py-0.5 text-xs font-semibold text-accent-500">Sold out</span>
        )}
      </span>
      <span className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <span
          className={`block h-full rounded-full ${soldOut ? 'bg-accent-500' : 'bg-brand-600'}`}
          style={{ width: `${percent}%` }}
        />
      </span>
    </span>
  );
}

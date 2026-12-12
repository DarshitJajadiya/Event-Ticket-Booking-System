import { useCallback, useEffect, useState } from 'react';
import { useApiClient } from '../auth/AuthContext';
import Alert from '../components/Alert';
import Button from '../components/Button';
import LoadingScreen from '../components/LoadingScreen';
import AddSeatsDialog from '../components/admin/AddSeatsDialog';
import DeleteEventDialog from '../components/admin/DeleteEventDialog';
import EventFormDialog from '../components/admin/EventFormDialog';
import { formatCategory, formatEventDate, formatPrice } from '../events/format';

const bySoonest = (a, b) => new Date(a.startsAt) - new Date(b.startsAt);

/**
 * Cells label themselves on phones (data-label), where each row becomes a card;
 * from md up it is a normal table. One DOM for both, so nothing is duplicated.
 */
const cell =
  'flex items-start justify-between gap-4 py-1 text-sm before:font-medium before:text-slate-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:align-middle md:before:content-none';

export default function AdminPage() {
  const client = useApiClient();
  const [result, setResult] = useState({ status: 'loading', events: [], error: '' });
  const [dialog, setDialog] = useState(null); // { type: 'create' | 'edit' | 'seats' | 'delete', event? }
  const [notice, setNotice] = useState('');

  const fetchEvents = useCallback(
    () =>
      client
        .get('/events')
        .then(
          ({ events }) => ({ status: 'ready', events, error: '' }),
          (error) => ({ status: 'error', events: [], error: error.message }),
        )
        .then(setResult),
    [client],
  );

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  function retry() {
    setResult((current) => ({ ...current, status: 'loading' }));
    fetchEvents();
  }

  /** Applies a change to the list, closes the dialog and announces it. */
  function finish(change, message) {
    setResult((current) => ({ ...current, events: change(current.events).sort(bySoonest) }));
    setDialog(null);
    setNotice(message);
  }

  const replace = (saved) => (events) => events.map((e) => (e.id === saved.id ? saved : e));
  const close = () => setDialog(null);
  const { status, events, error } = result;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Manage events</h1>
          <p className="mt-1 text-slate-600">Create, edit and remove upcoming events, and add seats when demand grows.</p>
        </div>
        <Button onClick={() => setDialog({ type: 'create' })} className="sm:self-auto">
          New event
        </Button>
      </div>

      {notice && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      <div className="mt-6">
        {status === 'loading' && <LoadingScreen message="Loading events…" />}

        {status === 'error' && (
          <div className="mx-auto max-w-md space-y-4 py-12 text-center">
            <Alert>{error}</Alert>
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          </div>
        )}

        {status === 'ready' && events.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold text-slate-900">No upcoming events</p>
            <p className="mt-1 text-slate-600">Create one to open bookings.</p>
          </div>
        )}

        {status === 'ready' && events.length > 0 && (
          <table className="block w-full md:table md:overflow-hidden md:rounded-2xl md:border md:border-slate-200 md:bg-white md:shadow-sm">
            <thead className="hidden bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 md:table-header-group">
              <tr>
                <th scope="col" className="px-4 py-3">Code</th>
                <th scope="col" className="px-4 py-3">Event</th>
                <th scope="col" className="px-4 py-3">Starts</th>
                <th scope="col" className="px-4 py-3">Price</th>
                <th scope="col" className="px-4 py-3">Seats</th>
                <th scope="col" className="px-4 py-3 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="block space-y-4 md:table-row-group md:space-y-0 md:divide-y md:divide-slate-100">
              {events.map((event) => (
                <tr
                  key={event.id}
                  className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:table-row md:rounded-none md:border-0 md:p-0 md:shadow-none"
                >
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
                  <td data-label="Starts" className={cell}>
                    <time dateTime={event.startsAt} className="text-right md:text-left">
                      {formatEventDate(event.startsAt)}
                    </time>
                  </td>
                  <td data-label="Price" className={cell}>
                    <span>{formatPrice(event.ticketPrice)}</span>
                  </td>
                  <td data-label="Seats" className={cell}>
                    <span className={event.seatsAvailable === 0 ? 'font-semibold text-accent-500' : ''}>
                      {event.seatsAvailable}
                    </span>
                  </td>
                  <td className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 md:mt-0 md:table-cell md:border-0 md:px-4 md:py-3 md:text-right">
                    <div className="flex flex-1 flex-wrap justify-end gap-2">
                      <Button variant="secondary" aria-label={`Edit ${event.name}`} onClick={() => setDialog({ type: 'edit', event })}>
                        Edit
                      </Button>
                      <Button variant="secondary" aria-label={`Add seats to ${event.name}`} onClick={() => setDialog({ type: 'seats', event })}>
                        + Seats
                      </Button>
                      <Button
                        variant="ghost"
                        aria-label={`Delete ${event.name}`}
                        onClick={() => setDialog({ type: 'delete', event })}
                        className="text-accent-500 hover:bg-accent-400/10"
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {dialog?.type === 'create' && (
        <EventFormDialog onClose={close} onSaved={(saved) => finish((list) => [...list, saved], `${saved.name} created`)} />
      )}
      {dialog?.type === 'edit' && (
        <EventFormDialog
          event={dialog.event}
          onClose={close}
          onSaved={(saved) => finish(replace(saved), `${saved.name} updated`)}
        />
      )}
      {dialog?.type === 'seats' && (
        <AddSeatsDialog
          event={dialog.event}
          onClose={close}
          onSaved={(saved, added) => finish(replace(saved), `Added ${added} seats to ${saved.name}`)}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteEventDialog
          event={dialog.event}
          onClose={close}
          onDeleted={(deleted) => finish((list) => list.filter((e) => e.id !== deleted.id), `${deleted.name} deleted`)}
        />
      )}
    </div>
  );
}

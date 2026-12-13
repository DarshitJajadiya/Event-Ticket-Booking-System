import { Link, useParams } from 'react-router';
import { bookingsToCsv } from '../admin/csv';
import { downloadCsv } from '../admin/download';
import { useApiQuery } from '../api/useApiQuery';
import Button from '../components/Button';
import ErrorState from '../components/ErrorState';
import LoadingScreen from '../components/LoadingScreen';
import BookingsTable from '../components/admin/BookingsTable';
import StatTiles from '../components/admin/StatTiles';
import { formatCategory, formatCount, formatEventSchedule, formatMoney } from '../events/format';

/** Totals over confirmed bookings: cancelled tickets went back on sale and were not paid for. */
function summarise(bookings) {
  const confirmed = bookings.filter((booking) => booking.status === 'confirmed');
  const sum = (field) => confirmed.reduce((total, booking) => total + booking[field], 0);
  return {
    ticketsSold: sum('tickets'),
    confirmedBookings: confirmed.length,
    // Rounded to paise so floating point never shows.
    revenue: Math.round(sum('totalPrice') * 100) / 100,
  };
}

/** Admin view of one event: its details, sales so far, and everyone who booked it. */
export default function AdminEventPage() {
  const { id } = useParams();
  const { status, data, error, reload } = useApiQuery(`/events/${id}/bookings`);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <Link
        to="/admin"
        className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-900"
      >
        <span aria-hidden="true">←</span> All events
      </Link>

      {status === 'loading' && <LoadingScreen message="Loading bookings…" />}

      {status === 'error' && <ErrorState message={error} onRetry={reload} />}

      {status === 'ready' && <EventBookings event={data.event} bookings={data.bookings} />}
    </div>
  );
}

function EventBookings({ event, bookings }) {
  const { ticketsSold, confirmedBookings, revenue } = summarise(bookings);

  function exportCsv() {
    const { id, eventCode, name } = event;
    const rows = bookings.map((booking) => ({ ...booking, event: { id, eventCode, name } }));
    downloadCsv(`${eventCode}-bookings.csv`, bookingsToCsv(rows));
  }

  return (
    <>
      <header className="mt-2">
        <p className="font-mono text-xs font-semibold text-slate-500">{event.eventCode}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{event.name}</h1>
        <p className="mt-1 text-slate-600">
          {event.venue} · {formatCategory(event.category)}
        </p>
        <p className="text-slate-600">
          <time dateTime={event.startsAt}>{formatEventSchedule(event.startsAt, event.endsAt)}</time>
        </p>
      </header>

      <StatTiles
        className="mt-6"
        stats={[
          ['Tickets sold', formatCount(ticketsSold)],
          ['Seats left', formatCount(event.seatsAvailable)],
          ['Confirmed bookings', formatCount(confirmedBookings)],
          ['Revenue', formatMoney(revenue)],
        ]}
      />

      <div className="mt-10 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-slate-900">Bookings</h2>
        {bookings.length > 0 && (
          <Button variant="secondary" onClick={exportCsv}>
            Export CSV
          </Button>
        )}
      </div>

      {bookings.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <p className="text-lg font-semibold text-slate-900">No bookings yet</p>
          <p className="mt-1 text-slate-600">People who book this event will appear here.</p>
        </div>
      ) : (
        <div className="mt-4">
          <BookingsTable bookings={bookings} />
        </div>
      )}
    </>
  );
}

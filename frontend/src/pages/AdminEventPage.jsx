import { Link, useParams } from 'react-router';
import { useApiQuery } from '../api/useApiQuery';
import ErrorState from '../components/ErrorState';
import LoadingScreen from '../components/LoadingScreen';
import { cell, row, table, tbody, thead } from '../components/admin/tableStyles';
import { formatCategory, formatDay, formatEventSchedule, formatMoney } from '../events/format';

const STATUS = {
  confirmed: { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-700' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-100 text-slate-600' },
};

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
  const stats = [
    ['Tickets sold', ticketsSold],
    ['Seats left', event.seatsAvailable],
    ['Confirmed bookings', confirmedBookings],
    ['Revenue', formatMoney(revenue)],
  ];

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

      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <dt className="text-sm font-medium text-slate-500">{label}</dt>
            <dd className="mt-1 text-2xl font-bold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 text-lg font-semibold text-slate-900">Bookings</h2>

      {bookings.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <p className="text-lg font-semibold text-slate-900">No bookings yet</p>
          <p className="mt-1 text-slate-600">People who book this event will appear here.</p>
        </div>
      ) : (
        <table aria-label="Bookings" className={`mt-4 ${table}`}>
          <thead className={thead}>
            <tr>
              <th scope="col" className="px-4 py-3">Booking</th>
              <th scope="col" className="px-4 py-3">Name</th>
              <th scope="col" className="px-4 py-3">Email</th>
              <th scope="col" className="px-4 py-3">Tickets</th>
              <th scope="col" className="px-4 py-3">Amount</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Booked on</th>
            </tr>
          </thead>
          <tbody className={tbody}>
            {bookings.map((booking) => {
              const badge = STATUS[booking.status];
              return (
                <tr key={booking.id} className={row}>
                  <td data-label="Booking" className={cell}>
                    <span className="font-mono text-xs font-semibold text-slate-700">#{booking.id}</span>
                  </td>
                  <td data-label="Name" className={cell}>
                    <span className="font-semibold text-slate-900">{booking.user.name}</span>
                  </td>
                  <td data-label="Email" className={cell}>
                    <span className="break-all text-right text-slate-600 md:text-left">{booking.user.email}</span>
                  </td>
                  <td data-label="Tickets" className={cell}>
                    <span>{booking.tickets}</span>
                  </td>
                  <td data-label="Amount" className={cell}>
                    <span>{formatMoney(booking.totalPrice)}</span>
                  </td>
                  <td data-label="Status" className={cell}>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </td>
                  <td data-label="Booked on" className={cell}>
                    <time dateTime={booking.bookedAt}>{formatDay(booking.bookedAt)}</time>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

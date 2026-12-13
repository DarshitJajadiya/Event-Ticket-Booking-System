import { Link } from 'react-router';
import { formatDay, formatMoney } from '../../events/format';
import { cell, row, table, tbody, thead } from './tableStyles';

const STATUS = {
  pending_payment: { label: 'Awaiting payment', className: 'bg-amber-50 text-amber-700' },
  confirmed: { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-700' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-100 text-slate-600' },
  expired: { label: 'Expired', className: 'bg-slate-100 text-slate-600' },
};

/**
 * Bookings with who made them. With `showEvent`, each row also names its event
 * and links to that event's page (for lists that span events).
 */
export default function BookingsTable({ bookings, showEvent = false }) {
  return (
    <table aria-label="Bookings" className={table}>
      <thead className={thead}>
        <tr>
          <th scope="col" className="px-4 py-3">Booking</th>
          {showEvent && <th scope="col" className="px-4 py-3">Event</th>}
          <th scope="col" className="px-4 py-3">Name</th>
          <th scope="col" className="px-4 py-3">Email</th>
          <th scope="col" className="px-4 py-3">Tickets</th>
          <th scope="col" className="px-4 py-3">Amount</th>
          <th scope="col" className="px-4 py-3">Status</th>
          <th scope="col" className="px-4 py-3">Payment</th>
          <th scope="col" className="px-4 py-3">Booked on</th>
        </tr>
      </thead>
      <tbody className={tbody}>
        {bookings.map((booking) => {
          const badge = STATUS[booking.status];
          return (
            <tr key={booking.id} className={row}>
              <td data-label="Booking" className={cell}>
                <span className="text-right md:text-left">
                  <span className="block font-mono text-xs font-semibold text-slate-700">#{booking.id}</span>
                  {booking.ticketCode && (
                    <span className="block font-mono text-xs text-slate-500" title="Ticket code">
                      {booking.ticketCode}
                    </span>
                  )}
                </span>
              </td>
              {showEvent && (
                <td data-label="Event" className={cell}>
                  <span className="text-right md:text-left">
                    <Link
                      to={`/admin/events/${booking.event.id}`}
                      className="block font-semibold text-brand-700 hover:text-brand-900 hover:underline"
                    >
                      {booking.event.name}
                    </Link>
                    <span className="block font-mono text-xs text-slate-500">{booking.event.eventCode}</span>
                  </span>
                </td>
              )}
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
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
              </td>
              <td data-label="Payment" className={cell}>
                <span className="text-right md:text-left">
                  {booking.utr && <span className="block font-mono text-xs font-semibold text-slate-700">{booking.utr}</span>}
                  {booking.payerUpiId && <span className="block break-all text-xs text-slate-500">{booking.payerUpiId}</span>}
                  {!booking.utr && !booking.payerUpiId && <span className="text-slate-400">—</span>}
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
  );
}

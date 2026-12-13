import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import BookingsPage from './BookingsPage';
import { makeBooking, makeHeldBooking } from '../test/fixtures';
import { renderWithRoutes, signedInClient } from '../test/utils';

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;

/** A booking's event, as the API returns it: ending three hours after it starts. */
const event = (id, name, startsAt = '2031-03-01T13:00:00.000Z') => ({
  id,
  eventCode: `EVT-${id}`,
  name,
  venue: 'City Arena',
  category: 'concert',
  startsAt,
  endsAt: new Date(new Date(startsAt).getTime() + THREE_HOURS_MS).toISOString(),
});

const UPCOMING = makeBooking({ id: 5, tickets: 2, totalPrice: 999, event: event(1, 'Rock Night') });
const CANCELLED = makeBooking({
  id: 6,
  status: 'cancelled',
  cancelledAt: '2026-12-11T08:00:00.000Z',
  canCancel: false,
  event: event(2, 'Jazz Brunch'),
});
const PAST = makeBooking({
  id: 7,
  canCancel: false,
  event: event(3, 'Comedy Hour', '2026-01-10T15:00:00.000Z'),
});

const HELD = makeHeldBooking({ id: 8, tickets: 3, totalPrice: 1500, event: event(4, 'Jazz Night') });
const EXPIRED = makeBooking({
  id: 9,
  status: 'expired',
  paidAt: null,
  utr: null,
  canCancel: false,
  event: event(5, 'Poetry Slam'),
});

function renderBookings(client) {
  renderWithRoutes(<Route path="/bookings" element={<BookingsPage />} />, { client, route: '/bookings' });
  return client;
}

function clientWithBookings(...bookings) {
  const client = signedInClient();
  client.get.mockResolvedValue({ bookings });
  return client;
}

const card = (name) => screen.getByRole('article', { name });

describe('BookingsPage', () => {
  it("lists the user's bookings with tickets, total and status", async () => {
    const client = renderBookings(clientWithBookings(UPCOMING));

    const booking = await screen.findByRole('article', { name: 'Rock Night' });
    expect(client.get).toHaveBeenCalledWith('/bookings/me');
    expect(within(booking).getByText('2 tickets')).toBeInTheDocument();
    expect(within(booking).getByText('₹999.00')).toBeInTheDocument();
    expect(within(booking).getByText('Confirmed')).toBeInTheDocument();
    expect(within(booking).getByText('City Arena')).toBeInTheDocument();
  });

  it('shows a loading state until the bookings arrive', async () => {
    const client = signedInClient();
    client.get.mockReturnValue(new Promise(() => {}));
    renderBookings(client);

    expect(await screen.findByRole('status')).toHaveTextContent(/loading your bookings/i);
  });

  it('points to the events page when there are no bookings yet', async () => {
    renderBookings(clientWithBookings());

    expect(await screen.findByText(/haven't booked anything yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/events');
  });

  it('shows an error with a way to try again', async () => {
    const client = signedInClient();
    client.get
      .mockRejectedValueOnce(new ApiError(0, 'Unable to reach the server.'))
      .mockResolvedValueOnce({ bookings: [UPCOMING] });
    renderBookings(client);

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
  });

  it('offers Cancel only on bookings that can still be cancelled', async () => {
    renderBookings(clientWithBookings(UPCOMING, CANCELLED, PAST));
    await screen.findByRole('article', { name: 'Rock Night' });

    expect(within(card('Rock Night')).getByRole('button', { name: 'Cancel booking for Rock Night' })).toBeEnabled();

    expect(within(card('Jazz Brunch')).getByText('Cancelled')).toBeInTheDocument();
    expect(within(card('Jazz Brunch')).queryByRole('button')).not.toBeInTheDocument();

    expect(within(card('Comedy Hour')).getByText('Past event')).toBeInTheDocument();
    expect(within(card('Comedy Hour')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('asks before cancelling, and does nothing if the user keeps the booking', async () => {
    const client = renderBookings(clientWithBookings(UPCOMING));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking for Rock Night' }));

    const dialog = screen.getByRole('dialog', { name: 'Cancel this booking?' });
    expect(dialog).toHaveTextContent('2 tickets for Rock Night');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep booking' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(client.post).not.toHaveBeenCalled();
  });

  it('cancels the booking and updates it in place', async () => {
    const client = clientWithBookings(UPCOMING);
    client.post.mockResolvedValue({
      booking: { ...UPCOMING, status: 'cancelled', cancelledAt: '2026-12-12T10:00:00.000Z', canCancel: false },
    });
    renderBookings(client);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking for Rock Night' }));

    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    expect(client.post).toHaveBeenCalledWith('/bookings/5/cancel');
    expect(await within(card('Rock Night')).findByText('Cancelled')).toBeInTheDocument();
    expect(within(card('Rock Night')).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Booking cancelled. 2 tickets released.');
  });

  it('explains why the server refused to cancel and leaves the booking unchanged', async () => {
    const client = clientWithBookings(UPCOMING);
    client.post.mockRejectedValue(
      new ApiError(409, 'This event has already started, so the booking can no longer be cancelled'),
    );
    renderBookings(client);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking for Rock Night' }));

    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already started');
    expect(screen.getByRole('dialog', { name: 'Cancel this booking?' })).toBeInTheDocument();
    expect(within(card('Rock Night')).getByText('Confirmed')).toBeInTheDocument();
  });

  describe('tickets', () => {
    it('shows the ticket code on a confirmed booking, and the QR code on request', async () => {
      renderBookings(clientWithBookings(UPCOMING));

      const booking = await screen.findByRole('article', { name: 'Rock Night' });
      expect(within(booking).getByText('Ticket K7Q9-XWD3-M2PF')).toBeInTheDocument();
      await userEvent.click(within(booking).getByRole('button', { name: 'View ticket for Rock Night' }));

      const ticket = screen.getByRole('dialog', { name: 'Your ticket' });
      expect(ticket).toHaveTextContent('2 tickets for Rock Night');
      expect(within(ticket).getByRole('img', { name: 'QR code for ticket K7Q9-XWD3-M2PF' })).toBeInTheDocument();

      await userEvent.click(within(ticket).getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('keeps the ticket available once the event has started, until it ends', async () => {
      const running = makeBooking({
        id: 10,
        canCancel: false,
        event: {
          ...event(6, 'Food Fest', new Date(Date.now() - 60 * 60 * 1000).toISOString()),
          endsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
      });
      renderBookings(clientWithBookings(running));

      const booking = await screen.findByRole('article', { name: 'Food Fest' });
      expect(within(booking).getByRole('button', { name: 'View ticket for Food Fest' })).toBeEnabled();
      expect(within(booking).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    });

    it('offers no ticket for a booking that is cancelled, expired or awaiting payment', async () => {
      renderBookings(clientWithBookings(CANCELLED, EXPIRED, HELD));

      await screen.findByRole('article', { name: 'Jazz Brunch' });
      expect(screen.queryByRole('button', { name: /view ticket/i })).not.toBeInTheDocument();
      expect(screen.queryByText(/^Ticket /)).not.toBeInTheDocument();
    });
  });

  describe('bookings awaiting payment', () => {
    it('shows the time left to pay, with Complete payment and Cancel', async () => {
      renderBookings(clientWithBookings(HELD));

      const held = await screen.findByRole('article', { name: 'Jazz Night' });
      expect(within(held).getByText('Awaiting payment')).toBeInTheDocument();
      expect(within(held).getByText(/Pay within \d+:\d\d/)).toBeInTheDocument();
      expect(within(held).getByRole('button', { name: 'Complete payment for Jazz Night' })).toBeEnabled();
      expect(within(held).getByRole('button', { name: 'Cancel booking for Jazz Night' })).toBeEnabled();
    });

    it('completes the payment with the UTR, shows the booking confirmed and opens its ticket', async () => {
      const client = clientWithBookings(HELD);
      client.post.mockResolvedValue({
        booking: { ...HELD, status: 'confirmed', utr: '412345678901', ticketCode: 'PAID-2345-6789', canPay: false },
      });
      renderBookings(client);
      await userEvent.click(await screen.findByRole('button', { name: 'Complete payment for Jazz Night' }));

      const dialog = screen.getByRole('dialog', { name: 'Complete payment' });
      expect(dialog).toHaveTextContent('asha@okaxis');
      expect(dialog).toHaveTextContent('₹1,500.00');
      await userEvent.type(within(dialog).getByLabelText('UTR or transaction ID'), '412345678901');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));

      expect(client.post).toHaveBeenCalledWith('/bookings/8/pay', { utr: '412345678901' });
      expect(await within(card('Jazz Night')).findByText('Confirmed')).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: 'Complete payment' })).not.toBeInTheDocument();
      const ticket = screen.getByRole('dialog', { name: 'Your ticket' });
      expect(within(ticket).getByRole('img', { name: 'QR code for ticket PAID-2345-6789' })).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Payment confirmed. Your ticket is ready.');
    });

    it('shows an expired hold without actions', async () => {
      renderBookings(clientWithBookings(EXPIRED));

      const expired = await screen.findByRole('article', { name: 'Poetry Slam' });
      expect(within(expired).getByText('Expired')).toBeInTheDocument();
      expect(within(expired).queryByRole('button')).not.toBeInTheDocument();
    });

    it('shows the UTR of a paid booking', async () => {
      renderBookings(clientWithBookings(UPCOMING));

      expect(await within(await screen.findByRole('article', { name: 'Rock Night' })).findByText(/UTR 412345678901/)).toBeInTheDocument();
    });
  });
});

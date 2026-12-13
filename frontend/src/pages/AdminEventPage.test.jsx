import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import AdminEventPage from './AdminEventPage';
import { bookingsToCsv } from '../admin/csv';
import { downloadCsv } from '../admin/download';
import { formatEventSchedule } from '../events/format';
import { makeEvent } from '../test/fixtures';
import { ADMIN, asRendered, renderWithRoutes, signedInClient } from '../test/utils';

vi.mock('../admin/download', () => ({ downloadCsv: vi.fn() }));

const ROCK = makeEvent({ id: 7, eventCode: 'ROCK-2031', name: 'Rock Night', venue: 'City Arena' });

/** A booking in the shape GET /events/:id/bookings returns. */
function attendeeBooking(overrides = {}) {
  return {
    id: 101,
    tickets: 2,
    totalPrice: 999,
    status: 'confirmed',
    bookedAt: '2026-12-10T09:30:00.000Z',
    cancelledAt: null,
    user: { id: 1, name: 'Asha Patel', email: 'asha@example.com' },
    ...overrides,
  };
}

const ASHA = attendeeBooking();
const RAVI = attendeeBooking({
  id: 102,
  tickets: 3,
  totalPrice: 1498.5,
  user: { id: 3, name: 'Ravi Kumar', email: 'ravi@example.com' },
});
const MEERA_CANCELLED = attendeeBooking({
  id: 103,
  tickets: 4,
  totalPrice: 1998,
  status: 'cancelled',
  cancelledAt: '2026-12-11T10:00:00.000Z',
  user: { id: 4, name: 'Meera Shah', email: 'meera@example.com' },
});

function renderPage(client) {
  renderWithRoutes(<Route path="/admin/events/:id" element={<AdminEventPage />} />, {
    client,
    route: '/admin/events/7',
  });
  return client;
}

function adminWith(bookings, event = ROCK) {
  const client = signedInClient(ADMIN);
  client.get.mockResolvedValue({ event, bookings });
  return client;
}

/** The value shown next to a summary label. */
const stat = (label) => screen.getByText(label).nextElementSibling;

describe('AdminEventPage', () => {
  it('loads the bookings for the event in the address', async () => {
    const client = renderPage(adminWith([ASHA]));

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(client.get).toHaveBeenCalledWith('/events/7/bookings');
  });

  it('shows the event details and a way back to all events', async () => {
    renderPage(adminWith([ASHA]));

    await screen.findByRole('heading', { name: 'Rock Night' });
    expect(screen.getByText('ROCK-2031')).toBeInTheDocument();
    expect(screen.getByText(/City Arena/)).toBeInTheDocument();
    expect(screen.getByText(asRendered(formatEventSchedule(ROCK.startsAt, ROCK.endsAt)))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /all events/i })).toHaveAttribute('href', '/admin');
  });

  it('lists who booked, with their email, tickets, amount paid, status and booking date', async () => {
    renderPage(adminWith([RAVI, ASHA]));

    const table = await screen.findByRole('table', { name: 'Bookings' });
    const ravi = within(table).getByRole('row', { name: /Ravi Kumar/ });
    expect(within(ravi).getByText('#102')).toBeInTheDocument();
    expect(within(ravi).getByText('ravi@example.com')).toBeInTheDocument();
    expect(within(ravi).getByText('3')).toBeInTheDocument();
    expect(within(ravi).getByText('₹1,498.50')).toBeInTheDocument();
    expect(within(ravi).getByText('Confirmed')).toBeInTheDocument();
    expect(within(ravi).getByText('10 Dec 2026')).toBeInTheDocument();
    expect(within(table).getByRole('row', { name: /Asha Patel/ })).toBeInTheDocument();
  });

  it('marks cancelled bookings', async () => {
    renderPage(adminWith([MEERA_CANCELLED]));

    const meera = await screen.findByRole('row', { name: /Meera Shah/ });

    expect(within(meera).getByText('Cancelled')).toBeInTheDocument();
  });

  it('sums up confirmed bookings only: tickets sold, bookings and revenue', async () => {
    renderPage(adminWith([RAVI, ASHA, MEERA_CANCELLED]));

    await screen.findByRole('heading', { name: 'Rock Night' });
    expect(stat('Tickets sold')).toHaveTextContent('5');
    expect(stat('Confirmed bookings')).toHaveTextContent('2');
    expect(stat('Revenue')).toHaveTextContent('₹2,497.50');
  });

  it('exports the bookings as a CSV file named after the event', async () => {
    renderPage(adminWith([RAVI, ASHA]));

    await userEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));

    const event = { id: ROCK.id, eventCode: 'ROCK-2031', name: 'Rock Night' };
    expect(downloadCsv).toHaveBeenCalledWith(
      'ROCK-2031-bookings.csv',
      bookingsToCsv([RAVI, ASHA].map((booking) => ({ ...booking, event }))),
    );
  });

  it('says so when nobody has booked yet', async () => {
    renderPage(adminWith([]));

    expect(await screen.findByText('No bookings yet')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    expect(stat('Tickets sold')).toHaveTextContent('0');
  });

  it('shows a loading state until the bookings arrive', async () => {
    const client = signedInClient(ADMIN);
    client.get.mockReturnValue(new Promise(() => {}));
    renderPage(client);

    expect(await screen.findByRole('status')).toHaveTextContent(/loading bookings/i);
  });

  it('shows the error with a way to try again', async () => {
    const client = signedInClient(ADMIN);
    client.get.mockRejectedValueOnce(new ApiError(404, 'Event not found')).mockResolvedValue({
      event: ROCK,
      bookings: [ASHA],
    });
    renderPage(client);

    expect(await screen.findByRole('alert')).toHaveTextContent('Event not found');
    expect(screen.getByRole('link', { name: /all events/i })).toHaveAttribute('href', '/admin');

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
  });
});

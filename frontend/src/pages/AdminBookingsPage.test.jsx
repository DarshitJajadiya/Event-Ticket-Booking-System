import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import AdminBookingsPage from './AdminBookingsPage';
import { bookingsToCsv } from '../admin/csv';
import { downloadCsv } from '../admin/download';
import { ADMIN, renderWithRoutes, signedInClient } from '../test/utils';

vi.mock('../admin/download', () => ({ downloadCsv: vi.fn() }));

/** A booking in the shape GET /admin/bookings returns. */
function adminBooking(overrides = {}) {
  return {
    id: 101,
    tickets: 2,
    totalPrice: 999,
    status: 'confirmed',
    bookedAt: '2026-12-10T09:30:00.000Z',
    cancelledAt: null,
    payerUpiId: 'asha@okaxis',
    utr: '412345678901',
    paidAt: '2026-12-10T09:33:00.000Z',
    ticketCode: 'K7Q9-XWD3-M2PF',
    user: { id: 1, name: 'Asha Patel', email: 'asha@example.com' },
    event: { id: 7, eventCode: 'ROCK-2031', name: 'Rock Night', startsAt: '2031-03-01T13:00:00.000Z' },
    ...overrides,
  };
}

const ASHA = adminBooking();
const RAVI = adminBooking({
  id: 102,
  tickets: 1,
  totalPrice: 250.5,
  status: 'cancelled',
  cancelledAt: '2026-12-11T10:00:00.000Z',
  ticketCode: 'RAVI-2345-6789',
  user: { id: 3, name: 'Ravi Kumar', email: 'ravi@example.com' },
  event: { id: 8, eventCode: 'JAZZ-2031', name: 'Jazz Brunch', startsAt: '2031-04-01T13:00:00.000Z' },
});

function renderPage(client) {
  renderWithRoutes(<Route path="/admin/bookings" element={<AdminBookingsPage />} />, {
    client,
    route: '/admin/bookings',
  });
  return client;
}

function adminWith(bookings) {
  const client = signedInClient(ADMIN);
  client.get.mockResolvedValue({ bookings });
  return client;
}

describe('AdminBookingsPage', () => {
  it('lists every booking with its event, booker, tickets, amount, status and date', async () => {
    const client = renderPage(adminWith([RAVI, ASHA]));

    expect(await screen.findByRole('heading', { name: 'All bookings' })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Bookings' });
    expect(client.get).toHaveBeenCalledWith('/admin/bookings');

    const ravi = within(table).getByRole('row', { name: /Ravi Kumar/ });
    expect(within(ravi).getByText('#102')).toBeInTheDocument();
    expect(within(ravi).getByText('RAVI-2345-6789')).toBeInTheDocument();
    expect(within(ravi).getByRole('link', { name: 'Jazz Brunch' })).toHaveAttribute('href', '/admin/events/8');
    expect(within(ravi).getByText('JAZZ-2031')).toBeInTheDocument();
    expect(within(ravi).getByText('ravi@example.com')).toBeInTheDocument();
    expect(within(ravi).getByText('₹250.50')).toBeInTheDocument();
    expect(within(ravi).getByText('Cancelled')).toBeInTheDocument();
    expect(within(ravi).getByText('10 Dec 2026')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /Asha Patel/ })).getByText('Confirmed')).toBeInTheDocument();
  });

  it('shows the payment: UTR and payer UPI ID, or awaiting payment and expired', async () => {
    const held = adminBooking({ id: 103, status: 'pending_payment', utr: null, paidAt: null, user: { id: 4, name: 'Meera Shah', email: 'meera@example.com' } });
    const expired = adminBooking({ id: 104, status: 'expired', utr: null, paidAt: null, user: { id: 5, name: 'Kabir Rao', email: 'kabir@example.com' } });
    renderPage(adminWith([ASHA, held, expired]));
    const table = await screen.findByRole('table', { name: 'Bookings' });

    const asha = within(table).getByRole('row', { name: /Asha Patel/ });
    expect(within(asha).getByText('412345678901')).toBeInTheDocument();
    expect(within(asha).getByText('asha@okaxis')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /Meera Shah/ })).getByText('Awaiting payment')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /Kabir Rao/ })).getByText('Expired')).toBeInTheDocument();
  });

  it('filters by every booking status', async () => {
    renderPage(adminWith([ASHA]));
    await screen.findByRole('table', { name: 'Bookings' });

    const options = within(screen.getByLabelText('Status')).getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['All statuses', 'Awaiting payment', 'Confirmed', 'Cancelled', 'Expired']);
  });

  it('searches and filters by status on the server', async () => {
    const client = renderPage(adminWith([RAVI, ASHA]));
    await screen.findByRole('table', { name: 'Bookings' });
    client.get.mockResolvedValue({ bookings: [RAVI] });

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search bookings' }), 'ravi');
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'cancelled');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(client.get).toHaveBeenLastCalledWith('/admin/bookings?status=cancelled&search=ravi');
    await screen.findByRole('row', { name: /Ravi Kumar/ });
    expect(screen.queryByRole('row', { name: /Asha Patel/ })).not.toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    renderPage(adminWith([]));

    expect(await screen.findByText('No bookings found')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
  });

  it('exports the bookings shown as a CSV file', async () => {
    renderPage(adminWith([RAVI, ASHA]));

    await userEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));

    expect(downloadCsv).toHaveBeenCalledWith('bookings.csv', bookingsToCsv([RAVI, ASHA]));
  });

  it('shows a loading state until the bookings arrive', async () => {
    const client = signedInClient(ADMIN);
    client.get.mockReturnValue(new Promise(() => {}));
    renderPage(client);

    expect(await screen.findByRole('status')).toHaveTextContent(/loading bookings/i);
  });

  it('shows the error with a way to try again', async () => {
    const client = signedInClient(ADMIN);
    client.get.mockRejectedValueOnce(new ApiError(0, 'Unable to reach the server.')).mockResolvedValue({ bookings: [ASHA] });
    renderPage(client);

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('row', { name: /Asha Patel/ })).toBeInTheDocument();
  });
});

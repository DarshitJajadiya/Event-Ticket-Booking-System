import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import BookingDialog from './BookingDialog';
import { makeBooking, makeEvent } from '../test/fixtures';
import { renderWithRoutes, signedInClient } from '../test/utils';

const EVENT = makeEvent({ id: 7, seatsAvailable: 3, ticketPrice: 499.5 });

async function renderDialog({ client = signedInClient(), event = EVENT } = {}) {
  const onClose = vi.fn();
  const onBooked = vi.fn();
  renderWithRoutes(
    <Route path="/events" element={<BookingDialog event={event} onClose={onClose} onBooked={onBooked} />} />,
    { client, route: '/events' },
  );
  await screen.findByRole('dialog', { name: 'Book Rock Night' });
  return { client, onClose, onBooked };
}

const ticketsInput = () => screen.getByLabelText('Tickets');
const addTicket = () => userEvent.click(screen.getByRole('button', { name: 'Add a ticket' }));
const removeTicket = () => screen.getByRole('button', { name: 'Remove a ticket' });
const confirm = () => userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

describe('BookingDialog', () => {
  it('starts at one ticket and shows the total', async () => {
    await renderDialog();

    expect(ticketsInput()).toHaveValue(1);
    expect(screen.getByTestId('total')).toHaveTextContent('₹499.50');
    expect(removeTicket()).toBeDisabled();
  });

  it('updates the total as tickets are added and removed', async () => {
    await renderDialog();

    await addTicket();
    await addTicket();
    expect(ticketsInput()).toHaveValue(3);
    expect(screen.getByTestId('total')).toHaveTextContent('₹1,498.50');

    await userEvent.click(removeTicket());
    expect(screen.getByTestId('total')).toHaveTextContent('₹999.00');
  });

  it('will not go past the seats available', async () => {
    await renderDialog();

    await addTicket();
    await addTicket();

    expect(screen.getByRole('button', { name: 'Add a ticket' })).toBeDisabled();
  });

  it('rejects a typed count above the seats available without calling the API', async () => {
    const { client } = await renderDialog();

    await userEvent.clear(ticketsInput());
    await userEvent.type(ticketsInput(), '5');
    await confirm();

    expect(ticketsInput()).toHaveAccessibleDescription('Only 3 seats left');
    expect(client.post).not.toHaveBeenCalled();
  });

  it('books the tickets and shows a confirmation', async () => {
    const client = signedInClient();
    const booking = makeBooking({ tickets: 2, totalPrice: 999 });
    client.post.mockResolvedValue({ booking });
    const { onBooked } = await renderDialog({ client });

    await addTicket();
    await confirm();

    expect(client.post).toHaveBeenCalledWith('/events/7/book', { tickets: 2 });
    expect(await screen.findByRole('heading', { name: /you're booked/i })).toBeInTheDocument();
    expect(screen.getByText(/2 tickets for Rock Night/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View my bookings' })).toHaveAttribute('href', '/bookings');
    expect(onBooked).toHaveBeenCalledWith(booking);
  });

  it('shows why the server refused the booking', async () => {
    const client = signedInClient();
    client.post.mockRejectedValue(
      new ApiError(409, 'This event has already started and can no longer be booked'),
    );
    const { onBooked } = await renderDialog({ client });

    await confirm();

    expect(await screen.findByRole('alert')).toHaveTextContent('already started');
    expect(onBooked).not.toHaveBeenCalled();
  });

  it('shows a ticket error from the server next to the tickets field', async () => {
    const client = signedInClient();
    client.post.mockRejectedValue(new ApiError(400, 'Invalid input', { tickets: 'Only 1 seat left' }));
    await renderDialog({ client });

    await confirm();

    expect(await screen.findByText('Only 1 seat left')).toBeInTheDocument();
    expect(ticketsInput()).toHaveAccessibleDescription('Only 1 seat left');
  });

  it('closes with the Close button or the Escape key', async () => {
    const { onClose } = await renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

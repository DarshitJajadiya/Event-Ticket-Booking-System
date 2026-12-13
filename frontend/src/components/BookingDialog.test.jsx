import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import BookingDialog from './BookingDialog';
import { makeHeldBooking, makeEvent } from '../test/fixtures';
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
const continueToUpi = () => userEvent.click(screen.getByRole('button', { name: 'Continue' }));
const upiInput = () => screen.getByLabelText('Your UPI ID');
const sendRequest = () => userEvent.click(screen.getByRole('button', { name: 'Send payment request' }));
const utrInput = () => screen.getByLabelText('UTR or transaction ID');
const confirmPayment = () => userEvent.click(screen.getByRole('button', { name: 'Confirm payment' }));

/** Picks `extraTickets` more than one ticket, enters a UPI ID and sends the payment request. */
async function holdSeats({ extraTickets = 1, upiId = 'asha@okaxis' } = {}) {
  for (let i = 0; i < extraTickets; i += 1) await addTicket();
  await continueToUpi();
  await userEvent.type(upiInput(), upiId);
  await sendRequest();
}

/** A client whose booking call holds two tickets for `held`. */
function clientHolding(held = makeHeldBooking({ id: 31, tickets: 2, totalPrice: 999 })) {
  const client = signedInClient();
  client.post.mockResolvedValueOnce({ booking: held });
  return { client, held };
}

describe('BookingDialog', () => {
  describe('choosing tickets', () => {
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

    it('rejects a typed count above the seats available without moving on', async () => {
      const { client } = await renderDialog();

      await userEvent.clear(ticketsInput());
      await userEvent.type(ticketsInput(), '5');
      await continueToUpi();

      expect(ticketsInput()).toHaveAccessibleDescription('Only 3 seats left');
      expect(client.post).not.toHaveBeenCalled();
    });
  });

  describe('entering the UPI ID', () => {
    it('asks for the UPI ID to pay from, with the amount, once tickets are chosen', async () => {
      const { client } = await renderDialog();

      await addTicket();
      await continueToUpi();

      expect(upiInput()).toBeInTheDocument();
      expect(screen.getByText(/2 tickets · ₹999.00/)).toBeInTheDocument();
      expect(client.post).not.toHaveBeenCalled();
    });

    it('goes back to the tickets, keeping the count', async () => {
      await renderDialog();
      await addTicket();
      await continueToUpi();

      await userEvent.click(screen.getByRole('button', { name: 'Back' }));

      expect(ticketsInput()).toHaveValue(2);
    });

    it('rejects a UPI ID that is not name@bank without calling the API', async () => {
      const { client } = await renderDialog();

      await holdSeats({ upiId: 'asha.okaxis' });

      expect(upiInput()).toHaveAccessibleDescription('Enter a valid UPI ID, like name@bank');
      expect(client.post).not.toHaveBeenCalled();
    });

    it('holds the seats, says a payment request was sent, and asks for the UTR', async () => {
      const { client, held } = clientHolding();
      const { onBooked } = await renderDialog({ client });

      await holdSeats({ upiId: ' Asha@OKAXIS ' });

      expect(client.post).toHaveBeenCalledWith('/events/7/book', { tickets: 2, upiId: 'asha@okaxis' });
      expect(await screen.findByRole('status')).toHaveTextContent(
        'Payment request for ₹999.00 sent to asha@okaxis. Complete it in your UPI app, then enter the UTR or transaction ID.',
      );
      expect(utrInput()).toBeInTheDocument();
      expect(screen.getByText(/Seats held for \d+:\d\d/)).toBeInTheDocument();
      expect(onBooked).toHaveBeenCalledWith(held);
    });

    it('shows a UPI ID error from the server next to the field', async () => {
      const client = signedInClient();
      client.post.mockRejectedValue(new ApiError(400, 'Validation failed', { upiId: 'Enter a valid UPI ID, like name@bank' }));
      await renderDialog({ client });

      await holdSeats();

      expect(await screen.findByText('Enter a valid UPI ID, like name@bank')).toBeInTheDocument();
      expect(upiInput()).toHaveAccessibleDescription('Enter a valid UPI ID, like name@bank');
    });

    it('goes back to the tickets with the error when the server says too few seats are left', async () => {
      const client = signedInClient();
      client.post.mockRejectedValue(new ApiError(400, 'Validation failed', { tickets: 'Only 1 seat left' }));
      await renderDialog({ client });

      await holdSeats();

      expect(await screen.findByText('Only 1 seat left')).toBeInTheDocument();
      expect(ticketsInput()).toHaveAccessibleDescription('Only 1 seat left');
    });

    it('shows why the server refused the booking', async () => {
      const client = signedInClient();
      client.post.mockRejectedValue(new ApiError(409, 'This event has already started and can no longer be booked'));
      const { onBooked } = await renderDialog({ client });

      await holdSeats();

      expect(await screen.findByRole('alert')).toHaveTextContent('already started');
      expect(onBooked).not.toHaveBeenCalled();
    });
  });

  describe('confirming the payment', () => {
    it('sends the UTR and shows the confirmed booking with its ticket', async () => {
      const { client, held } = clientHolding();
      client.post.mockResolvedValueOnce({
        booking: { ...held, status: 'confirmed', utr: '412345678901', ticketCode: 'K7Q9-XWD3-M2PF', canPay: false },
      });
      await renderDialog({ client });
      await holdSeats();

      await userEvent.type(await screen.findByLabelText('UTR or transaction ID'), ' 412345678901 ');
      await confirmPayment();

      expect(client.post).toHaveBeenLastCalledWith('/bookings/31/pay', { utr: '412345678901' });
      expect(await screen.findByRole('heading', { name: /you're booked/i })).toBeInTheDocument();
      expect(screen.getByText(/2 tickets for Rock Night/)).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'QR code for ticket K7Q9-XWD3-M2PF' })).toBeInTheDocument();
      expect(screen.getByText('K7Q9-XWD3-M2PF')).toBeInTheDocument();
      expect(screen.getByText(/a copy will also be emailed to you/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'View my bookings' })).toHaveAttribute('href', '/bookings');
    });

    it('rejects a UTR that is not 8 to 35 letters or digits without calling the API', async () => {
      const { client } = clientHolding();
      await renderDialog({ client });
      await holdSeats();

      await userEvent.type(await screen.findByLabelText('UTR or transaction ID'), '1234');
      await confirmPayment();

      expect(utrInput()).toHaveAccessibleDescription('Enter the UTR or transaction ID: 8 to 35 letters or digits');
      expect(client.post).toHaveBeenCalledTimes(1);
    });

    it('shows a UTR the server refused next to the field', async () => {
      const { client } = clientHolding();
      client.post.mockRejectedValueOnce(new ApiError(409, 'This UTR has already been used for another booking'));
      await renderDialog({ client });
      await holdSeats();

      await userEvent.type(await screen.findByLabelText('UTR or transaction ID'), '412345678901');
      await confirmPayment();

      expect(await screen.findByText('This UTR has already been used for another booking')).toBeInTheDocument();
      expect(utrInput()).toHaveAccessibleDescription('This UTR has already been used for another booking');
    });

    it('says the payment window has closed once the hold runs out, and stops taking a UTR', async () => {
      const { client } = clientHolding(makeHeldBooking({ id: 31, expiresAt: new Date(Date.now() - 1000).toISOString() }));
      await renderDialog({ client });

      await holdSeats();

      expect(await screen.findByText(/payment window has closed/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Confirm payment' })).not.toBeInTheDocument();
    });
  });

  describe('for a free event', () => {
    it('books straight away, with no payment step, and shows the ticket', async () => {
      const client = signedInClient();
      const booking = makeHeldBooking({
        id: 32,
        status: 'confirmed',
        totalPrice: 0,
        payerUpiId: null,
        ticketCode: 'FREE-2345-6789',
        canPay: false,
      });
      client.post.mockResolvedValue({ booking });
      const { onBooked } = await renderDialog({ client, event: makeEvent({ id: 9, name: 'Rock Night', ticketPrice: 0 }) });

      await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

      expect(client.post).toHaveBeenCalledWith('/events/9/book', { tickets: 1 });
      expect(await screen.findByRole('heading', { name: /you're booked/i })).toBeInTheDocument();
      expect(screen.queryByLabelText('Your UPI ID')).not.toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'QR code for ticket FREE-2345-6789' })).toBeInTheDocument();
      expect(onBooked).toHaveBeenCalledWith(booking);
    });
  });

  it('closes with the Close button or the Escape key', async () => {
    const { onClose } = await renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

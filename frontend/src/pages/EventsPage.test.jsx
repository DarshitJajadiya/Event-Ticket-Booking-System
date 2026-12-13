import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import EventsPage from './EventsPage';
import { makeEvent, makeHeldBooking } from '../test/fixtures';
import { renderWithRoutes, signedInClient } from '../test/utils';

const ROCK = makeEvent({ id: 1, name: 'Rock Night', category: 'concert', seatsAvailable: 42 });
const JAZZ = makeEvent({ id: 2, name: 'Jazz Brunch', category: 'concert', venue: 'Blue Room' });

function renderEvents(client) {
  renderWithRoutes(<Route path="/events" element={<EventsPage />} />, { client, route: '/events' });
  return client;
}

function clientWithEvents(...responses) {
  const client = signedInClient();
  responses.forEach((response) => client.get.mockResolvedValueOnce(response));
  return client;
}

const searchButton = () => screen.getByRole('button', { name: 'Search' });

describe('EventsPage', () => {
  it('lists the upcoming events with a count', async () => {
    const client = renderEvents(clientWithEvents({ events: [ROCK, JAZZ] }));

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Jazz Brunch' })).toBeInTheDocument();
    expect(screen.getByText('2 events')).toBeInTheDocument();
    expect(client.get).toHaveBeenCalledWith('/events');
  });

  it('shows a loading state until the events arrive', async () => {
    const client = signedInClient();
    client.get.mockReturnValue(new Promise(() => {}));
    renderEvents(client);

    expect(await screen.findByRole('status')).toHaveTextContent(/loading events/i);
  });

  it('says so when there are no events', async () => {
    renderEvents(clientWithEvents({ events: [] }));

    expect(await screen.findByText(/no events match/i)).toBeInTheDocument();
  });

  it('shows an error with a way to try again', async () => {
    const client = signedInClient();
    client.get
      .mockRejectedValueOnce(new ApiError(0, 'Unable to reach the server.'))
      .mockResolvedValueOnce({ events: [ROCK] });
    renderEvents(client);

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
  });

  describe('searching', () => {
    const searchBox = () => screen.getByRole('searchbox', { name: 'Search events' });

    it('searches the event name and venue with one box', async () => {
      const client = renderEvents(clientWithEvents({ events: [ROCK, JAZZ] }, { events: [JAZZ] }));
      await screen.findByRole('heading', { name: 'Rock Night' });

      expect(searchBox()).toHaveAttribute('placeholder', 'Search by event or venue');
      expect(screen.queryByLabelText('Venue')).not.toBeInTheDocument();
      await userEvent.type(searchBox(), 'blue room');
      await userEvent.click(searchButton());

      expect(client.get).toHaveBeenLastCalledWith('/events/search?q=blue+room');
      expect(await screen.findByText('1 event')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Rock Night' })).not.toBeInTheDocument();
    });

    it('searches when Enter is pressed in the search box', async () => {
      const client = renderEvents(clientWithEvents({ events: [ROCK] }, { events: [ROCK] }));
      await screen.findByRole('heading', { name: 'Rock Night' });

      await userEvent.type(searchBox(), 'rock{Enter}');

      expect(client.get).toHaveBeenLastCalledWith('/events/search?q=rock');
    });

    it('combines every filter that has a value into one search', async () => {
      const client = renderEvents(clientWithEvents({ events: [ROCK] }, { events: [ROCK] }));
      await screen.findByRole('heading', { name: 'Rock Night' });

      await userEvent.type(searchBox(), 'arena');
      await userEvent.selectOptions(screen.getByLabelText('Category'), 'concert');
      await userEvent.type(screen.getByLabelText('From'), '2031-03-01');
      await userEvent.type(screen.getByLabelText('To'), '2031-03-31');
      await userEvent.type(screen.getByLabelText('Min price'), '100');
      await userEvent.type(screen.getByLabelText('Max price'), '600');
      await userEvent.click(searchButton());

      expect(client.get).toHaveBeenLastCalledWith(
        '/events/search?q=arena&category=concert&from=2031-03-01&to=2031-03-31&minPrice=100&maxPrice=600',
      );
    });

    it('catches an impossible price range before searching', async () => {
      const client = renderEvents(clientWithEvents({ events: [ROCK] }));
      await screen.findByRole('heading', { name: 'Rock Night' });

      await userEvent.type(screen.getByLabelText('Min price'), '500');
      await userEvent.type(screen.getByLabelText('Max price'), '100');
      await userEvent.click(searchButton());

      expect(screen.getByLabelText('Max price')).toHaveAccessibleDescription('Max price must not be below min price');
      expect(client.get).toHaveBeenCalledTimes(1);
    });

    it('offers Search, not Clear, before anything has been searched', async () => {
      renderEvents(clientWithEvents({ events: [ROCK] }));
      await screen.findByRole('heading', { name: 'Rock Night' });

      await userEvent.type(searchBox(), 'rock');

      expect(searchButton()).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    });

    it('turns Search into Clear once a search is shown, and Clear resets everything', async () => {
      const client = renderEvents(clientWithEvents({ events: [ROCK, JAZZ] }, { events: [JAZZ] }, { events: [ROCK, JAZZ] }));
      await screen.findByRole('heading', { name: 'Rock Night' });
      await userEvent.type(searchBox(), 'jazz');
      await userEvent.selectOptions(screen.getByLabelText('Category'), 'concert');
      await userEvent.click(searchButton());
      await screen.findByText('1 event');

      expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

      expect(searchBox()).toHaveValue('');
      expect(screen.getByLabelText('Category')).toHaveValue('');
      expect(client.get).toHaveBeenLastCalledWith('/events');
      expect(await screen.findByText('2 events')).toBeInTheDocument();
      expect(searchButton()).toBeInTheDocument();
    });

    it('turns Clear back into Search when a filter is changed, so the new search can run', async () => {
      const client = renderEvents(clientWithEvents({ events: [ROCK, JAZZ] }, { events: [JAZZ] }, { events: [ROCK] }));
      await screen.findByRole('heading', { name: 'Rock Night' });
      await userEvent.type(searchBox(), 'jazz');
      await userEvent.click(searchButton());
      await screen.findByText('1 event');

      await userEvent.clear(searchBox());
      await userEvent.type(searchBox(), 'rock');
      await userEvent.click(searchButton());

      expect(client.get).toHaveBeenLastCalledWith('/events/search?q=rock');
      expect(await screen.findByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
    });

    it('offers to clear the filters when a search finds nothing', async () => {
      const client = renderEvents(clientWithEvents({ events: [ROCK] }, { events: [] }, { events: [ROCK] }));
      await screen.findByRole('heading', { name: 'Rock Night' });
      await userEvent.type(searchBox(), 'ballet');
      await userEvent.click(searchButton());

      expect(await screen.findByText(/no events match/i)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Show all events' }));

      expect(client.get).toHaveBeenLastCalledWith('/events');
      expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    });
  });

  it('books from a card and refreshes the seats left once they are held for payment', async () => {
    const client = clientWithEvents(
      { events: [ROCK] },
      { events: [{ ...ROCK, seatsAvailable: 41 }] },
    );
    client.post.mockResolvedValue({ booking: makeHeldBooking({ tickets: 1, totalPrice: 499.5 }) });
    renderEvents(client);
    await screen.findByText('42 seats left');

    await userEvent.click(screen.getByRole('button', { name: 'Book tickets for Rock Night' }));
    const dialog = screen.getByRole('dialog', { name: 'Book Rock Night' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await userEvent.type(within(dialog).getByLabelText('Your UPI ID'), 'asha@okaxis');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send payment request' }));
    await within(dialog).findByLabelText('UTR or transaction ID');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('41 seats left')).toBeInTheDocument();
  });
});

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TOAST_DURATION_MS, ToastProvider, useToast } from './ToastContext';

function Trigger() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success('Event created')}>success</button>
      <button onClick={() => toast.error('Something went wrong')}>error</button>
    </>
  );
}

function renderToasts() {
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );
}

const click = (name) => act(() => screen.getByRole('button', { name }).click());

describe('toasts', () => {
  afterEach(() => vi.useRealTimers());

  it('lasts four seconds', () => {
    expect(TOAST_DURATION_MS).toBe(4000);
  });

  it('announces a success politely and an error at once', () => {
    renderToasts();

    click('success');
    click('error');

    expect(screen.getByRole('status')).toHaveTextContent('Event created');
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
  });

  it('closes itself after four seconds', () => {
    vi.useFakeTimers();
    renderToasts();

    click('success');
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS - 1));
    expect(screen.getByRole('status')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('waits while the pointer is over it, then finishes the remaining time', () => {
    vi.useFakeTimers();
    renderToasts();
    click('error');
    const toast = screen.getByRole('alert');

    act(() => vi.advanceTimersByTime(3000));
    act(() => toast.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
    act(() => vi.advanceTimersByTime(10000));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    act(() => toast.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('can be dismissed straight away', async () => {
    renderToasts();
    click('success');

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows at most three at a time, dropping the oldest', () => {
    renderToasts();

    click('error');
    click('success');
    click('success');
    click('success');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getAllByRole('status')).toHaveLength(3);
  });

  it('throws a helpful error when used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Trigger />)).toThrow(/useToast must be used inside <ToastProvider>/);
  });
});

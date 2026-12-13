import { render, screen } from '@testing-library/react';
import TicketPass from './TicketPass';

describe('TicketPass', () => {
  it('shows the ticket code as text and as a QR code, with what to do with them', () => {
    render(<TicketPass ticketCode="K7Q9-XWD3-M2PF" />);

    const qr = screen.getByRole('img', { name: 'QR code for ticket K7Q9-XWD3-M2PF' });
    expect(qr.tagName.toLowerCase()).toBe('svg');
    expect(screen.getByText('K7Q9-XWD3-M2PF')).toBeInTheDocument();
    expect(screen.getByText(/show this QR code or ticket code at the entrance/i)).toBeInTheDocument();
  });

  it('draws a different QR code for a different ticket', () => {
    const { container, rerender } = render(<TicketPass ticketCode="K7Q9-XWD3-M2PF" />);
    const first = container.querySelector('svg').innerHTML;

    rerender(<TicketPass ticketCode="ABCD-EFGH-JKLM" />);

    expect(container.querySelector('svg').innerHTML).not.toBe(first);
  });
});

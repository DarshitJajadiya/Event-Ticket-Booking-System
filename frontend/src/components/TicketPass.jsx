import { QRCodeSVG } from 'qrcode.react';

/**
 * A booking's ticket: its QR code and ticket code, for the entrance. The QR
 * code holds just the ticket code, which staff can also type into the admin
 * bookings search.
 */
export default function TicketPass({ ticketCode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-brand-500/30 bg-brand-50 p-5 text-center">
      <QRCodeSVG
        value={ticketCode}
        size={176}
        level="M"
        marginSize={2}
        role="img"
        aria-label={`QR code for ticket ${ticketCode}`}
        className="rounded-lg bg-white"
      />
      <p className="mt-3 text-xs font-semibold tracking-widest text-slate-500 uppercase">Ticket code</p>
      <p className="font-mono text-xl font-bold tracking-wider text-slate-900">{ticketCode}</p>
      <p className="mt-2 text-sm text-slate-600">Show this QR code or ticket code at the entrance.</p>
    </div>
  );
}

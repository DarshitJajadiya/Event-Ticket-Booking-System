/**
 * QR code images for emails. An email's HTML shows its QR code with
 * <img src="cid:ticket-qr">; the mailer attaches the image under that id.
 */
const QRCode = require('qrcode');

/** Content-ID the HTML uses to refer to the inline QR code image. */
const TICKET_QR_CID = 'ticket-qr';

// Medium error correction survives a scuffed or dim phone screen; the quiet
// zone (margin) is the blank border scanners need.
const QR_OPTIONS = { errorCorrectionLevel: 'M', margin: 2, width: 240 };

/** @returns {Promise<Buffer>} the QR code for `text` as a PNG */
function qrCodePng(text) {
  return QRCode.toBuffer(text, { ...QR_OPTIONS, type: 'png' });
}

/** @returns {Promise<string>} the QR code for `text` as a data: URL, for files viewed in a browser */
function qrCodeDataUrl(text) {
  return QRCode.toDataURL(text, QR_OPTIONS);
}

module.exports = { TICKET_QR_CID, qrCodePng, qrCodeDataUrl };

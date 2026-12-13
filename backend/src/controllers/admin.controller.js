/**
 * HTTP layer for the admin console's cross-event views.
 */
const adminService = require('../services/admin.service');

async function summary(req, res) {
  res.json({ summary: await adminService.getSummary() });
}

async function listBookings(req, res) {
  res.json({ bookings: await adminService.listBookings(req.query) });
}

module.exports = { summary, listBookings };

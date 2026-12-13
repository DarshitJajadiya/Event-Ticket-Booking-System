/**
 * /api/events routes. Every route requires a signed-in user; changes require an admin.
 */
const { Router } = require('express');
const eventController = require('../controllers/event.controller');
const bookingController = require('../controllers/booking.controller');
const { authenticate, requireRole } = require('../middlewares/auth');

const router = Router();
const adminOnly = requireRole('admin');

router.use(authenticate);

router.get('/', eventController.list);
// Declared before /:id routes so "search" is never treated as an id.
router.get('/search', eventController.search);
router.post('/', adminOnly, eventController.create);
router.put('/:id', adminOnly, eventController.update);
router.delete('/:id', adminOnly, eventController.remove);
router.get('/:id/bookings', adminOnly, bookingController.listForEvent);
router.post('/:id/book', bookingController.book);
router.post('/:id/add-seats', adminOnly, eventController.addSeats);

module.exports = router;

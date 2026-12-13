/**
 * /api/admin routes: the admin console's views of the data. Every route
 * requires a signed-in admin.
 */
const { Router } = require('express');
const adminController = require('../controllers/admin.controller');
const eventController = require('../controllers/event.controller');
const { authenticate, requireRole } = require('../middlewares/auth');

const router = Router();

router.use(authenticate, requireRole('admin'));

router.get('/summary', adminController.summary);
router.get('/events', eventController.listWithSales);
router.get('/bookings', adminController.listBookings);

module.exports = router;

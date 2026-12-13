/**
 * /api/bookings routes. Every route requires a signed-in user.
 */
const { Router } = require('express');
const bookingController = require('../controllers/booking.controller');
const { authenticate } = require('../middlewares/auth');

const router = Router();

router.use(authenticate);

router.get('/me', bookingController.listMine);
router.post('/:id/pay', bookingController.pay);
router.post('/:id/cancel', bookingController.cancel);

module.exports = router;

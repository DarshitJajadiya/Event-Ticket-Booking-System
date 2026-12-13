/**
 * Mounts every feature router under /api.
 */
const { Router } = require('express');
const authRoutes = require('./auth.routes');
const eventRoutes = require('./event.routes');
const bookingRoutes = require('./booking.routes');
const userRoutes = require('./user.routes');
const adminRoutes = require('./admin.routes');

const router = Router();

/** Liveness check for local development and deployment platforms. */
router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

router.use('/auth', authRoutes);
router.use('/events', eventRoutes);
router.use('/bookings', bookingRoutes);
router.use('/users', userRoutes);
router.use('/admin', adminRoutes);

module.exports = router;

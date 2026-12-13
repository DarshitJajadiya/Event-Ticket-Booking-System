/**
 * /api/users routes: the signed-in user's own account.
 */
const { Router } = require('express');
const userController = require('../controllers/user.controller');
const { authenticate } = require('../middlewares/auth');

const router = Router();

router.use(authenticate);

router.patch('/me', userController.updateMe);
router.put('/me/password', userController.changePassword);

module.exports = router;

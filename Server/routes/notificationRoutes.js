const express = require('express');
const router = express.Router();

const {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');
const { validateQuery } = require('../middleware/validate');
const { listNotificationsQuerySchema } = require('../validators/notificationValidators');

router.use(protect);
router.get('/', validateQuery(listNotificationsQuerySchema), listNotifications);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', markNotificationRead);

module.exports = router;

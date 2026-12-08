const express = require('express');
const router = express.Router();

const { getUsers, getMyProfile, updateMyProfile, updateUserRole, updateUserStatus } = require('../controllers/userController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { validateQuery } = require('../middleware/validate');
const { listUsersQuerySchema, updateRoleSchema, updateUserStatusSchema, updateMyProfileSchema } = require('../validators/userValidators');

router.use(protect);

router.get('/me/profile', getMyProfile);
router.patch('/me/profile', validate(updateMyProfileSchema), updateMyProfile);
router.get('/', authorize('super_admin', 'dept_admin'), validateQuery(listUsersQuerySchema), getUsers);
router.patch('/:id/role', authorize('super_admin'), validate(updateRoleSchema), updateUserRole);
router.patch('/:id/status', authorize('super_admin'), validate(updateUserStatusSchema), updateUserStatus);

module.exports = router;

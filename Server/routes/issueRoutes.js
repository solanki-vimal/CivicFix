// IMPORTANT: GET /mine is registered before GET /:id so the fixed route
// doesn't get interpreted as an issue identifier.

const express = require('express');
const router = express.Router();

const {
  createIssue,
  getIssues,
  getQueueIssues,
  getMyIssues,
  getIssueById,
  updateIssueStatus,
  getUpvoteState,
  toggleUpvote,
} = require('../controllers/issueController');

const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { validateQuery } = require('../middleware/validate');
const upload = require('../middleware/upload');
const { MAX_ISSUE_IMAGES } = require('../constants/issueLimits');
const {
  createIssueSchema,
  updateStatusSchema,
  listIssuesQuerySchema,
  queueIssuesQuerySchema,
  myIssuesQuerySchema,
} = require('../validators/issueValidators');

router.post(
  '/', 
  protect, 
  authorize('citizen'), 
  upload.array('images', MAX_ISSUE_IMAGES),
  validate(createIssueSchema),  
  createIssue
);
router.get('/', validateQuery(listIssuesQuerySchema), getIssues);
router.get('/queue', protect, authorize('staff', 'dept_admin'), validateQuery(queueIssuesQuerySchema), getQueueIssues);
router.get('/mine', protect, authorize('citizen'), validateQuery(myIssuesQuerySchema), getMyIssues);
router.get('/:id/upvote', protect, authorize('citizen'), getUpvoteState);
router.get('/:id', getIssueById);
router.patch(
  '/:id/status',
  protect,
  authorize('staff', 'dept_admin', 'super_admin'),
  validate(updateStatusSchema),
  updateIssueStatus
);
router.patch('/:id/upvote', protect, authorize('citizen'), toggleUpvote);
router.use('/:id/comments', require('./commentRoutes'));

module.exports = router;

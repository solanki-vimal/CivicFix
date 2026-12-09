const EmailOutbox = require('../models/EmailOutbox');
const { sendEmail } = require('../utils/sendEmail');

const POLL_INTERVAL_MS = 5000;
const STALE_LOCK_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const MAX_BACKOFF_MS = 6 * 60 * 60 * 1000;
const SENT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 10;

let timer;
let draining = false;

const retryDelay = (attempt) => Math.min(60_000 * (2 ** (attempt - 1)), MAX_BACKOFF_MS);

const claimNextEmail = async () => {
  const now = new Date();
  const staleLock = new Date(now.getTime() - STALE_LOCK_MS);
  return EmailOutbox.findOneAndUpdate(
    {
      $or: [
        { status: 'pending', nextAttemptAt: { $lte: now } },
        { status: 'processing', lockedAt: { $lte: staleLock } },
      ],
    },
    { $set: { status: 'processing', lockedAt: now } },
    { returnDocument: 'after', sort: { nextAttemptAt: 1, createdAt: 1 } }
  );
};

const deliver = async (job) => {
  try {
    await sendEmail({ to: job.to, subject: job.subject, text: job.text, html: job.html });
    const now = new Date();
    await EmailOutbox.updateOne(
      { _id: job._id, status: 'processing' },
      {
        $set: {
          status: 'sent',
          sentAt: now,
          expiresAt: new Date(now.getTime() + SENT_RETENTION_MS),
          lockedAt: null,
          lastError: null,
        },
      }
    );
  } catch (error) {
    const attempts = job.attempts + 1;
    const failedPermanently = attempts >= MAX_ATTEMPTS;
    const lastError = String(error.message || error).slice(0, 1000);
    await EmailOutbox.updateOne(
      { _id: job._id, status: 'processing' },
      {
        $set: {
          status: failedPermanently ? 'failed' : 'pending',
          attempts,
          nextAttemptAt: new Date(Date.now() + retryDelay(attempts)),
          lockedAt: null,
          lastError,
        },
      }
    );
    console.error(`[Email outbox] ${failedPermanently ? 'Giving up' : 'Retry scheduled'} for job ${job._id} after attempt ${attempts}: ${lastError}`);
  }
};

const drainQueue = async () => {
  if (draining) return;
  draining = true;
  try {
    for (let count = 0; count < BATCH_SIZE; count += 1) {
      const job = await claimNextEmail();
      if (!job) break;
      await deliver(job);
    }
  } catch (error) {
    console.error(`[Email outbox] Queue poll failed: ${error.message}`);
  } finally {
    draining = false;
  }
};

const startEmailOutboxWorker = () => {
  if (timer) return;
  timer = setInterval(drainQueue, POLL_INTERVAL_MS);
  timer.unref?.();
  void drainQueue();
  console.log('📨 Email outbox worker started');
};

module.exports = { startEmailOutboxWorker, drainQueue };

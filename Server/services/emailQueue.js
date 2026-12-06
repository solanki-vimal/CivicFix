const EmailOutbox = require('../models/EmailOutbox');

const enqueueEmail = async (message, { session, notification } = {}) => {
  const [job] = await EmailOutbox.create(
    [{
      notification,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      nextAttemptAt: new Date(),
    }],
    session ? { session } : {}
  );
  return job;
};

module.exports = { enqueueEmail };

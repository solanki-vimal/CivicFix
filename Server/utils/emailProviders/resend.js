const { Resend } = require('resend');

const send = async (message) => {
  const client = new Resend(process.env.RESEND_API_KEY);
  const senderName = process.env.EMAIL_FROM_NAME || 'CivicFix';
  const from = `${senderName} <${process.env.EMAIL_FROM_ADDRESS || process.env.RESEND_FROM_EMAIL}>`;
  const { data, error } = await client.emails.send({ from, ...message });
  if (error) throw new Error(error.message || 'Email provider rejected the message');
  return data;
};

module.exports = { send };

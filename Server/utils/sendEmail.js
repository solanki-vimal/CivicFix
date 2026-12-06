// Provider-neutral email entry point. Switch providers with EMAIL_PROVIDER;
// application features only depend on sendEmail and the named message helpers.
const providers = {
  resend: require('./emailProviders/resend'),
  brevo: require('./emailProviders/brevo'),
};

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[character]));

const sendEmail = async (message) => {
  const providerName = (process.env.EMAIL_PROVIDER || 'resend').toLowerCase();
  const provider = providers[providerName];
  if (!provider) throw new Error(`Unsupported email provider: ${providerName}`);
  return provider.send(message);
};

const buildPasswordResetEmail = (to, resetUrl) => {
  const safeUrl = escapeHtml(resetUrl);
  return {
    to,
    subject: 'Reset your CivicFix password',
    text: `You requested a password reset for your CivicFix account. This link is valid for 1 hour: ${resetUrl}`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2>Reset your password</h2>
        <p>You requested a password reset for your CivicFix account. This link is valid for 1 hour.</p>
        <p><a href="${safeUrl}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;">Reset Password</a></p>
        <p>If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  };
};

const STATUS_LABELS = {
  pending: 'Pending',
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

const buildIssueStatusEmail = ({ to, recipientName, issueTitle, issueId, fromStatus, toStatus }) => {
  const issueUrl = `${process.env.CLIENT_URL}/issues/${encodeURIComponent(issueId)}`;
  const safeName = escapeHtml(recipientName || 'there');
  const safeTitle = escapeHtml(issueTitle);
  const oldStatus = STATUS_LABELS[fromStatus] || fromStatus;
  const newStatus = STATUS_LABELS[toStatus] || toStatus;
  return {
    to,
    subject: `Update on your CivicFix report: ${newStatus}`,
    text: `Hello ${recipientName || 'there'}, the status of "${issueTitle}" changed from ${oldStatus} to ${newStatus}. View your report: ${issueUrl}`,
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#173b3b">
        <h2>There is an update on your report</h2>
        <p>Hello ${safeName},</p>
        <p>The status of <strong>${safeTitle}</strong> changed from <strong>${escapeHtml(oldStatus)}</strong> to <strong>${escapeHtml(newStatus)}</strong>.</p>
        <p><a href="${escapeHtml(issueUrl)}">View your report</a></p>
      </div>
    `,
  };
};

module.exports = { sendEmail, buildPasswordResetEmail, buildIssueStatusEmail };

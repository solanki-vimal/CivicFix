/*
Validates required environment variables at startup — fails fast instead
of letting the server run with a missing secret/connection string.
*/

const requiredEnvVars = [
  'PORT',
  'NODE_ENV',
  'CLIENT_URL',
  'MONGO_URI',
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_CALLBACK_URL',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
];

const validateEnv = () => {
  const missing = requiredEnvVars.filter((key) => !process.env[key]);
  const emailProvider = (process.env.EMAIL_PROVIDER || 'resend').toLowerCase();
  if (!['resend', 'brevo'].includes(emailProvider)) {
    console.error('❌ EMAIL_PROVIDER must be either "resend" or "brevo"');
    process.exit(1);
  }
  const providerKey = emailProvider === 'brevo' ? 'BREVO_API_KEY' : 'RESEND_API_KEY';
  if (!process.env[providerKey]) missing.push(providerKey);
  if (!process.env.EMAIL_FROM_ADDRESS && !process.env.RESEND_FROM_EMAIL) {
    missing.push('EMAIL_FROM_ADDRESS');
  }
  if (missing.length > 0) {
    console.error(`❌ Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
  console.log('✅ All environment variables validated');
};

module.exports = { validateEnv };

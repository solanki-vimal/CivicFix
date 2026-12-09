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
  const errors = [];
  const production = process.env.NODE_ENV === 'production';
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

  if (!['development', 'test', 'production'].includes(process.env.NODE_ENV)) {
    errors.push('NODE_ENV must be development, test, or production');
  }
  if (!/^\d+$/.test(String(process.env.PORT)) || Number(process.env.PORT) < 1 || Number(process.env.PORT) > 65535) {
    errors.push('PORT must be a valid TCP port');
  }
  if (!/^\d+\s*(ms|s|m|h|d)$/.test(String(process.env.JWT_EXPIRES_IN || ''))) {
    errors.push('JWT_EXPIRES_IN must be a duration such as 15m or 7d');
  }
  if (!/^mongodb(?:\+srv)?:\/\//i.test(String(process.env.MONGO_URI || ''))) {
    errors.push('MONGO_URI must use mongodb:// or mongodb+srv://');
  }

  const cookieSameSite = (process.env.COOKIE_SAME_SITE || (production ? 'none' : 'strict')).toLowerCase();
  if (!['strict', 'lax', 'none'].includes(cookieSameSite)) {
    errors.push('COOKIE_SAME_SITE must be strict, lax, or none');
  }
  if (!production && cookieSameSite === 'none') {
    errors.push('COOKIE_SAME_SITE=none requires HTTPS and is only allowed in production');
  }

  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? (production ? 1 : 0));
  if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 10) {
    errors.push('TRUST_PROXY_HOPS must be an integer from 0 to 10');
  }
  if (production && trustProxyHops < 1) {
    errors.push('TRUST_PROXY_HOPS must be at least 1 when deployed behind a reverse proxy');
  }

  try {
    const client = new URL(process.env.CLIENT_URL);
    if (client.origin !== process.env.CLIENT_URL || client.pathname !== '/' || client.search || client.hash) {
      errors.push('CLIENT_URL must be an origin only, with no trailing slash, path, query, or hash');
    }
    if (production && client.protocol !== 'https:') errors.push('CLIENT_URL must use HTTPS in production');
  } catch {
    errors.push('CLIENT_URL must be a valid absolute URL');
  }

  try {
    const callback = new URL(process.env.GOOGLE_CALLBACK_URL);
    if (production && callback.protocol !== 'https:') errors.push('GOOGLE_CALLBACK_URL must use HTTPS in production');
  } catch {
    errors.push('GOOGLE_CALLBACK_URL must be a valid absolute URL');
  }

  if (production && String(process.env.JWT_SECRET || '').length < 32) {
    errors.push('JWT_SECRET must contain at least 32 characters in production');
  }
  if (production && /localhost|127\.0\.0\.1/i.test(String(process.env.MONGO_URI || ''))) {
    errors.push('MONGO_URI must not point to localhost in production');
  }

  if (missing.length > 0) {
    console.error(`❌ Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (errors.length > 0) {
    console.error(`❌ Invalid environment configuration: ${errors.join('; ')}`);
    process.exit(1);
  }
  console.log('✅ All environment variables validated');
};

module.exports = { validateEnv };

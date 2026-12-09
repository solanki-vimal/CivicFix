// Load environment variables early
require('dotenv').config();

// Validate all required env vars before anything else starts up
const { validateEnv } = require('./config/index');
validateEnv();

const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const passport = require('passport');
const mongoose = require('mongoose');
const Notification = require('./models/Notification');
const EmailOutbox = require('./models/EmailOutbox');
const connectDB = require('./config/db');
const { init: initSocket } = require('./config/socket');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { generalLimiter } = require('./middleware/rateLimiter');
const verifyRequestOrigin = require('./middleware/verifyRequestOrigin');
const { startEmailOutboxWorker } = require('./services/emailOutboxWorker');

// Load Passport strategies (Local + Google) — must be required after passport itself
require('./config/passport');

// Database will be connected during startServer() startup phase

const app = express();
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? (process.env.NODE_ENV === 'production' ? 1 : 0));
app.set('trust proxy', trustProxyHops);

// ─── Middleware ───────────────────────────────────────────────────────────────

// Sets 14+ secure HTTP response headers (CSP, X-Frame-Options, HSTS, etc.)
app.use(helmet());

// CORS configuration (allow requests from frontend client)
// credentials: true is required for cookies/sessions, requiring a strict origin.
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);

// CORS alone does not prevent cookie-authenticated cross-site form requests.
app.use(verifyRequestOrigin);

// Rate limiting on all routes (a stricter authLimiter gets applied to
// auth-specific routes once they exist, in Week 2)
app.use(generalLimiter);

// Do not let browsers or shared intermediaries cache account-specific API data.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Cookie Parser is required to parse req.cookies.token for JWT auth
app.use(cookieParser());

// Body parsers
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '20kb' }));

// Passport is used only for its Local + Google strategies here — auth state
// lives in the JWT cookie, not server-side, so passport.session() is skipped.
app.use(passport.initialize());

// ─── Routes ───────────────────────────────────────────────────────────────────

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/departments', require('./routes/departmentRoutes'));
app.use('/api/categories', require('./routes/categoryRoutes'));
app.use('/api/issues', require('./routes/issueRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));

// Liveness is independent of MongoDB so orchestrators can distinguish a
// running process from one that is ready to serve database-backed requests.
app.get('/health/live', (req, res) => {
  res.status(200).json({
    status: 'UP',
    timestamp: new Date(),
    environment: process.env.NODE_ENV,
  });
});

const reportReadiness = (req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({
    status: databaseReady ? 'UP' : 'DOWN',
    database: databaseReady ? 'connected' : 'disconnected',
    timestamp: new Date(),
    environment: process.env.NODE_ENV,
  });
};

app.get('/health/ready', reportReadiness);
app.get('/health', reportReadiness); // retain the existing endpoint as readiness

// ─── Error Handlers ───────────────────────────────────────────────────────────

// Catch 404 and forward to error handler
app.use(notFound);

// Central error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // 1. Establish Database Connection
    await connectDB();

    // These collections are written inside transactions; ensure the MongoDB
    // collections and their indexes exist before accepting status changes.
    await Promise.all([Notification.init(), EmailOutbox.init()]);

    // 2. Wrap Express in a raw http.Server — Socket.io needs to attach to
    //    this directly, it can't attach to the Express app object itself.
    const httpServer = http.createServer(app);

    // 3. Initialize Socket.io on the same server
    initSocket(httpServer);

    // Deliver queued emails and retry transient provider failures.
    startEmailOutboxWorker();

    // 4. Start Express Server listening
    const server = httpServer.listen(PORT, () => {
      console.log(
        `🚀 Server running in ${process.env.NODE_ENV} mode on port ${PORT}`
      );
    });

    // Handle unhandled promise rejections gracefully
    process.on('unhandledRejection', (error, promise) => {
      console.error(`❌ Unhandled Rejection: ${error.message}`);
      // Close server & exit process
      server.close(() => process.exit(1));
    });
  } catch (error) {
    console.error(`❌ Server failed to start: ${error.message}`);
    process.exit(1);
  }
};

startServer();

// middleware/errorHandler.js
// Centralized Express error handler middleware.
// Catches and formats error responses in the standard format.

const { MAX_ISSUE_IMAGES } = require('../constants/issueLimits');

const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

const errorHandler = (error, req, res, next) => {
  // If the status code is 200, change it to 500 (since it is an error) —
  // or use error.statusCode if it was set explicitly (e.g. via AppError)
  let statusCode = error.statusCode || (res.statusCode === 200 ? 500 : res.statusCode);
  let message = error.message || 'Internal Server Error';

  // Mongoose bad ObjectId
  if (error.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${error.path}: ${error.value}`;
  }

  // Mongoose validation error
  if (error.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(error.errors).map((e) => e.message).join(', ');
  }

  // Mongoose duplicate key
  if (error.code === 11000) {
    statusCode = 400;
    const field = Object.keys(error.keyValue)[0];
    message = `${field} already exists`;
  }

  // Multer upload errors (file too large, too many files, wrong field name)
  if (error.name === 'MulterError') {
    statusCode = 400;
    if (error.code === 'LIMIT_FILE_SIZE') {
      message = 'Each image must be under 5 MB';
    } else if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      message = `A maximum of ${MAX_ISSUE_IMAGES} images is allowed per issue`;
    } else {
      message = error.message;
    }
  }

  // JWT errors
  if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  }
  if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
  }

  // Keep operational errors useful to callers, but don't expose internal
  // exception messages (for example database or provider errors) in 5xx APIs.
  if (statusCode >= 500 && !error.isOperational) {
    message = 'Internal Server Error';
  }

  res.status(statusCode);

  console.error(`[Error Handler] ${error.stack}`);

  // Keep the public error envelope stable across environments. Stack traces
  // remain in server logs and are never part of the API contract.
  res.json({ success: false, message });
};

module.exports = { notFound, errorHandler };

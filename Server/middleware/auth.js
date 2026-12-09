// Authentication and authorization middlewares.
// Verifies JWT token and checks role permissions.

const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const User = require('../models/User');
const AppError = require('../utils/AppError');

// Protect routes - verify JWT token
const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) {
    throw new AppError('Not authorized, no token provided', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new AppError('Not authorized, token failed', 401);
  }

  // Reload the account on every protected request so role and active-state
  // changes take effect immediately, even while an older JWT is still valid.
  const user = await User.findById(decoded.id);
  if (
    !user ||
    !user.isActive ||
    (decoded.tokenVersion ?? 0) !== (user.tokenVersion || 0)
  ) {
    throw new AppError('Not authorized, account is unavailable', 401);
  }

  req.user = user;
  next();
});

// Authorize roles - grant access only to specific roles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403);
      throw new Error(`Role '${req.user ? req.user.role : 'anonymous'}' is not authorized to access this resource`);
    }
    next();
  };
};

module.exports = { protect, authorize };

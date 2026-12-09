
const crypto = require('crypto');
const mongoose = require('mongoose');
const passport = require('passport');
const asyncHandler = require('express-async-handler');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { generateToken, sendTokenResponse, cookieOptions } = require('../utils/generateToken');
const { buildPasswordResetEmail } = require('../utils/sendEmail');
const { enqueueEmail } = require('../services/emailQueue');
const { disconnectUserSockets } = require('../config/socket');
const { sendSuccess } = require('../utils/apiResponse');

// @desc   Register a new citizen account
// @route  POST /api/auth/signup
// @access Public
const signup = asyncHandler(async (req, res, next) => {
  const { name, email, password } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    return next(new AppError('An account with this email already exists', 409));
  }

  const user = await User.create({ name, email, password, role: 'citizen' });
  sendTokenResponse(user, 201, res, 'Account created');
});

// @desc   Log in with email and password
// @route  POST /api/auth/login
// @access Public
const login = (req, res, next) => {
  passport.authenticate('local', { session: false }, async (err, user, info) => {
    if (err) return next(err);
    if (!user) return next(new AppError((info && info.message) || 'Invalid email or password', 401));

    try {
      user.lastLogin = new Date();
      await user.save();

      sendTokenResponse(user, 200, res);
    } catch (error) {
      next(error);
    }
  })(req, res, next);
};

// @desc   Initiates the Google OAuth2 consent redirect
// @route  GET /api/auth/google
// @access Public
const googleAuth = passport.authenticate('google', {
  scope: ['profile', 'email'],
  session: false,
});

// @desc   Google OAuth callback — creates/links user, sets JWT cookie, redirects to frontend
// @route  GET /api/auth/google/callback
// @access Public
const googleCallback = (req, res, next) => {
  passport.authenticate('google', { session: false }, async (err, user, info) => {
    if (err) return next(err);

    if (!user) {
      const reason = encodeURIComponent((info && info.message) || 'google_auth_failed');
      return res.redirect(`${process.env.CLIENT_URL}/login?error=${reason}`);
    }

    try {
      user.lastLogin = new Date();
      await user.save();

      const token = generateToken(user._id, user.tokenVersion || 0);
      res.cookie('token', token, cookieOptions());

      res.redirect(process.env.CLIENT_URL);
    } catch (error) {
      next(error);
    }
  })(req, res, next);
};

// @desc   Clear the JWT cookie
// @route  POST /api/auth/logout
// @access Private
const logout = asyncHandler(async (req, res) => {
  const clearOptions = cookieOptions();
  delete clearOptions.maxAge;
  res.clearCookie('token', clearOptions);
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  disconnectUserSockets(req.user._id);
  sendSuccess(res, null, { message: 'Logged out' });
});

// @desc   Return the currently authenticated user
// @route  GET /api/auth/me
// @access Private
const getMe = asyncHandler(async (req, res) => {
  sendSuccess(res, {
      _id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      avatar: req.user.avatar,
      department: req.user.department || null,
      createdAt: req.user.createdAt,
    });
});

// @desc   Send a signed, time-limited password reset link via configured email provider
// @route  POST /api/auth/forgot-password
// @access Public
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  // Always return the same response whether or not the account exists,
  // so this endpoint can't be used to enumerate registered emails.
  if (user) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const resetUrl = `${process.env.CLIENT_URL}/reset-password/${rawToken}`;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        user.resetPasswordToken = crypto.createHash('sha256').update(rawToken).digest('hex');
        user.resetPasswordExpires = Date.now() + 60 * 60 * 1000; // 1 hour
        await user.save({ session, validateBeforeSave: false });
        await enqueueEmail(buildPasswordResetEmail(user.email, resetUrl), { session });
      });
    } finally {
      await session.endSession();
    }
  }

  sendSuccess(res, null, { message: 'Reset link sent to your email' });
});

// @desc   Verify the reset token and set a new password
// @route  POST /api/auth/reset-password/:token
// @access Public
const resetPassword = asyncHandler(async (req, res, next) => {
  const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: Date.now() },
  }).select('+resetPasswordToken +resetPasswordExpires');

  if (!user) {
    return next(new AppError('Reset link is invalid or has expired', 400));
  }

  user.password = req.body.password;
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  disconnectUserSockets(user._id);

  sendSuccess(res, null, { message: 'Password updated successfully' });
});

module.exports = {
  signup,
  login,
  googleAuth,
  googleCallback,
  logout,
  getMe,
  forgotPassword,
  resetPassword,
};

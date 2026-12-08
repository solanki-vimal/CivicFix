  // Shared JSON success envelope for API controllers.
// Optional response metadata (pagination, counts) always lives under `meta`.
const sendSuccess = (res, data = null, { statusCode = 200, message, meta } = {}) => {
  const body = { success: true, data };
  if (message) body.message = message;
  if (meta && Object.keys(meta).length > 0) body.meta = meta;
  return res.status(statusCode).json(body);
};

module.exports = { sendSuccess };

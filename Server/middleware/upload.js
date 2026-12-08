// Multer configured with memory storage — files are held as Buffers in RAM
// and never written to disk. The buffer is streamed directly to Cloudinary in utils/uploadToCloudinary.js.

const multer = require('multer');
const { MAX_ISSUE_IMAGES } = require('../constants/issueLimits');
const AppError = require('../utils/AppError');

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_FILES = MAX_ISSUE_IMAGES;

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(new AppError('Only JPG, PNG, and WEBP images are allowed', 400));
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES,
  },
});

module.exports = upload;

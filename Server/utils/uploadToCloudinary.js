// Streams an in-memory buffer (from Multer) directly to Cloudinary — never
// touches disk.

const cloudinary = require('../config/cloudinary');

const uploadBuffer = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'civicfix/issues',
        transformation: [{ width: 1200, crop: 'limit' }, { quality: 80, fetch_format: 'webp' }],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve({ secureUrl: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
  });

const deleteIssueImages = async (publicIds = []) => {
  const ids = publicIds.filter(Boolean);
  const results = await Promise.allSettled(ids.map((publicId) =>
    Promise.resolve().then(() => cloudinary.uploader.destroy(publicId, { invalidate: true }))
  ));

  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      const reason = result.reason?.message || String(result.reason);
      console.error(`[Cloudinary cleanup] Could not delete ${ids[index]}: ${reason}`);
    }
  });
};

// Upload in parallel but retain public IDs so failed batches and database
// failures can remove any assets that were already created.
const uploadIssueImages = async (files) => {
  if (!files || files.length === 0) return { urls: [], publicIds: [] };

  const results = await Promise.allSettled(files.map((file) => uploadBuffer(file.buffer)));
  const uploaded = results
    .filter((result) => result.status === 'fulfilled')
    .map((result) => result.value);
  const failed = results.find((result) => result.status === 'rejected');

  if (failed) {
    await deleteIssueImages(uploaded.map((image) => image.publicId));
    throw failed.reason;
  }

  return {
    urls: uploaded.map((image) => image.secureUrl),
    publicIds: uploaded.map((image) => image.publicId),
  };
};

module.exports = { uploadIssueImages, deleteIssueImages };

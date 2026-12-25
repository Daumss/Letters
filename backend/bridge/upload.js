const multer = require('multer');
const sharp = require('sharp');

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

exports.singleImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_TYPES.has(file.mimetype)) return cb(new Error('이미지 파일만 업로드할 수 있습니다.'));
    cb(null, true);
  }
}).single('image');

async function decodeImage(buffer) {
  const meta = await sharp(buffer, { limitInputPixels: 25_000_000 }).metadata();
  if (!ALLOWED_TYPES.has(meta.format ? `image/${meta.format === 'jpeg' ? 'jpeg' : meta.format}` : '')) {
    throw new Error('이미지 파일만 업로드할 수 있습니다.');
  }
  return meta;
}

exports.toProfileWebp = async (buffer) => {
  await decodeImage(buffer);
  return sharp(buffer, { limitInputPixels: 25_000_000 })
    .rotate()
    .resize(256, 256, { fit: 'cover' })
    .webp({ quality: 82 })
    .toBuffer();
};

const MEDIA_NAME = /^[A-Za-z0-9_-]{1,128}\.(webp|png|jpg|jpeg|gif)$/i;

exports.isAllowedMediaName = (name) => MEDIA_NAME.test(name || '');

exports.toMediaUrl = (name) => {
  if (!MEDIA_NAME.test(name || '')) return null;
  const base = (process.env.MEDIA_BASE_URL || '').replace(/\/+$/, '');
  return `${base}/${name}`;
};

exports.toMediaName = (value) => {
  if (typeof value !== 'string' || !value) return null;
  if (MEDIA_NAME.test(value)) return value;
  const base = (process.env.MEDIA_BASE_URL || '').replace(/\/+$/, '');
  if (base && value.startsWith(base + '/')) {
    const name = value.slice(base.length + 1);
    return MEDIA_NAME.test(name) ? name : null;
  }
  return null;
};

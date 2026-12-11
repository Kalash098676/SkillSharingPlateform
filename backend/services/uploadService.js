import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import cloudinary, { cloudinaryEnabled } from '../config/cloudinary.js';
import config from '../config/env.js';
import { detectImageType } from '../middleware/upload.js';
import ApiError from '../utils/ApiError.js';

const uploadsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');

/** Upload an avatar to Cloudinary (or local disk when Cloudinary isn't configured). */
export async function uploadAvatar(file) {
  const ext = detectImageType(file?.buffer);
  if (!ext) throw ApiError.badRequest('The uploaded file is not a valid image');

  if (cloudinaryEnabled) {
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder: 'skillbridge/avatars',
            resource_type: 'image',
            transformation: [{ width: 400, height: 400, crop: 'fill', gravity: 'face' }, { quality: 'auto', fetch_format: 'auto' }],
          },
          (err, res) => (err ? reject(err) : resolve(res))
        )
        .end(file.buffer);
    });
    return { url: result.secure_url, publicId: result.public_id };
  }

  await fs.mkdir(uploadsDir, { recursive: true });
  const filename = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
  await fs.writeFile(path.join(uploadsDir, filename), file.buffer);
  return { url: `${config.serverUrl}/uploads/${filename}`, publicId: `local:${filename}` };
}

export async function deleteAvatar(publicId) {
  if (!publicId) return;
  try {
    if (publicId.startsWith('local:')) {
      const name = path.basename(publicId.slice(6));
      await fs.unlink(path.join(uploadsDir, name));
    } else if (cloudinaryEnabled) {
      await cloudinary.uploader.destroy(publicId);
    }
  } catch {
    /* best effort cleanup */
  }
}

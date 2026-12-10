import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';

const MAX_DONATION_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

export interface UploadedDonationPhotoMeta {
  storageKey: string;
  originalName: string;
  mimeType: 'image/jpeg' | 'image/png';
  sizeBytes: number;
}

declare global {
  namespace Express {
    interface Request {
      uploadedDonationPhoto?: UploadedDonationPhotoMeta;
    }
  }
}

function getDonationsPhotoRoot(): string {
  const configured =
    env.UPLOAD_DIR?.trim() || path.join(process.cwd(), 'uploads', 'private');
  return path.resolve(configured, 'donations');
}

function hasValidImageMagicBytes(
  mimeType: 'image/jpeg' | 'image/png',
  buffer: Buffer
): boolean {
  if (mimeType === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  return (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  );
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DONATION_PHOTO_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
      callback(
        new AppError(
          'Optional item photo must be a valid JPG or PNG image.',
          400
        )
      );
      return;
    }
    callback(null, true);
  },
});

const parseSinglePhoto = upload.single('photo');

/**
 * Parses optional multipart photo uploads for direct donations while leaving
 * standard JSON donation requests completely untouched.
 */
export function parseOptionalDonationPhoto(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.is('multipart/form-data')) {
    next();
    return;
  }

  parseSinglePhoto(req, res, (err: unknown) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(new AppError('Donation photo must not exceed 5 MB.', 400));
          return;
        }
        next(new AppError('Invalid donation upload request.', 400));
        return;
      }
      next(err);
      return;
    }

    const file = req.file;
    if (!file) {
      next();
      return;
    }

    const normalizedMime: 'image/jpeg' | 'image/png' =
      file.mimetype.toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';

    if (!hasValidImageMagicBytes(normalizedMime, file.buffer)) {
      next(
        new AppError(
          'Uploaded photo signature does not match a valid JPG or PNG image.',
          400
        )
      );
      return;
    }

    const ext = normalizedMime === 'image/png' ? '.png' : '.jpg';
    const storageKey = `${crypto.randomUUID()}${ext}`;
    const targetDir = getDonationsPhotoRoot();
    const targetPath = path.join(targetDir, storageKey);

    void fs
      .mkdir(targetDir, { recursive: true })
      .then(() => fs.writeFile(targetPath, file.buffer))
      .then(() => {
        req.uploadedDonationPhoto = {
          storageKey,
          originalName: path.basename(file.originalname || `photo${ext}`).slice(0, 120),
          mimeType: normalizedMime,
          sizeBytes: file.size,
        };
        next();
      })
      .catch((writeErr) => next(writeErr));
  });
}

export async function readDonationPhotoBuffer(storageKey: string): Promise<Buffer> {
  const safeName = path.basename(storageKey);
  const fullPath = path.join(getDonationsPhotoRoot(), safeName);
  return fs.readFile(fullPath);
}

export async function removeDonationPhotoFile(storageKey?: string | null): Promise<void> {
  if (!storageKey) return;
  const safeName = path.basename(storageKey);
  const fullPath = path.join(getDonationsPhotoRoot(), safeName);
  await fs.rm(fullPath, { force: true }).catch(() => undefined);
}

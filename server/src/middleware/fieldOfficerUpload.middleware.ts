import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../config/env';
import { AppError } from './error.middleware';
import type { StoredPrivateDocument } from './upload.middleware';

export const MAX_FIELD_OFFICER_DOC_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FIELD_OFFICER_DOC_SIZE_BYTES,
    files: 2,
  },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
      callback(
        new AppError(
          'Invalid document type. Only PDF, JPG, and PNG files are permitted.',
          400
        )
      );
      return;
    }
    callback(null, true);
  },
});

const rawFieldOfficerFields = upload.fields([
  { name: 'qualificationCertificate', maxCount: 1 },
  { name: 'experienceCertificate', maxCount: 1 },
]);

export function uploadFieldOfficerRegistrationDocuments(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  rawFieldOfficerFields(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new AppError('Document size must not exceed 5 MB.', 400));
        return;
      }
      next(new AppError('Invalid file upload request.', 400));
      return;
    }

    next(err);
  });
}

function hasValidMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) {
    return false;
  }

  if (ext === '.pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }

  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (ext === '.png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }

  return false;
}

async function persistOfficerPrivateFile(
  file: Express.Multer.File,
  docLabel: 'qualification' | 'experience'
): Promise<StoredPrivateDocument> {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
    throw new AppError(
      'Invalid document type. Only PDF, JPG, and PNG files are permitted.',
      400
    );
  }

  if (file.size <= 0 || file.size > MAX_FIELD_OFFICER_DOC_SIZE_BYTES) {
    throw new AppError('Document size must be between 1 byte and 5 MB.', 400);
  }

  if (!hasValidMagicBytes(file.buffer, ext)) {
    throw new AppError(
      'Uploaded file content does not match the declared PDF/JPG/PNG format.',
      400
    );
  }

  const officerDir = path.join(env.UPLOAD_DIR, 'field-officers');
  await fs.mkdir(officerDir, { recursive: true });

  const documentId = `fodoc_${crypto.randomUUID()}`;
  const storageKey = `field-officers/${docLabel}-${crypto.randomUUID()}${ext}`;
  const absolutePath = path.join(env.UPLOAD_DIR, storageKey);

  await fs.writeFile(absolutePath, file.buffer, { mode: 0o600 });

  return {
    documentId,
    storageKey,
    originalName: path.basename(file.originalname || `${docLabel}${ext}`),
    mimeType: mime,
    sizeBytes: file.size,
  };
}

export async function saveFieldOfficerRegistrationDocuments(
  req: Request
): Promise<{
  qualificationCertificate: StoredPrivateDocument;
  experienceCertificate?: StoredPrivateDocument;
}> {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const qualFile = files?.qualificationCertificate?.[0];
  const expFile = files?.experienceCertificate?.[0];

  if (!qualFile) {
    throw new AppError('Qualification certificate document is required.', 400);
  }

  const qualificationCertificate = await persistOfficerPrivateFile(qualFile, 'qualification');

  if (!expFile) {
    return { qualificationCertificate };
  }

  try {
    const experienceCertificate = await persistOfficerPrivateFile(expFile, 'experience');
    return { qualificationCertificate, experienceCertificate };
  } catch (error) {
    await cleanupFieldOfficerDocuments([qualificationCertificate]);
    throw error;
  }
}

export async function cleanupFieldOfficerDocuments(
  docs: Array<StoredPrivateDocument | undefined>
): Promise<void> {
  for (const doc of docs) {
    if (!doc) continue;
    try {
      const resolved = path.resolve(env.UPLOAD_DIR, doc.storageKey);
      if (resolved.startsWith(path.resolve(env.UPLOAD_DIR) + path.sep)) {
        await fs.unlink(resolved);
      }
    } catch {
      // Ignore cleanup errors for files that were never written or already removed
    }
  }
}

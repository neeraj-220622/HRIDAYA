import crypto from 'crypto';
import path from 'path';
import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../config/env';
import {
  deletePrivateBinary,
  type PrivateStorageDriver,
  savePrivateBinary,
} from '../services/privateDocumentStorage.service';
import { AppError } from './error.middleware';

export const MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.pdf']);
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf',
]);

export interface StoredEvidenceFile {
  storageKey: string;
  storageDriver?: PrivateStorageDriver;
  gridFsFileId?: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EVIDENCE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
      callback(
        new AppError(
          'Invalid evidence file type. Only JPG, PNG, and PDF files are allowed.',
          400
        )
      );
      return;
    }
    callback(null, true);
  },
});

const rawEvidenceUpload = upload.single('evidenceFile');

export function uploadInspectionEvidenceFile(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  rawEvidenceUpload(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new AppError('Evidence file size must not exceed 5 MB.', 400));
        return;
      }
      next(new AppError('Invalid evidence upload request.', 400));
      return;
    }

    next(err);
  });
}

function hasValidMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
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

export function resolvePrivateEvidencePath(storageKey: string): string {
  const evidenceRoot = path.resolve(env.UPLOAD_DIR, 'inspection-evidence');
  const resolved = path.resolve(evidenceRoot, storageKey);
  if (!resolved.startsWith(evidenceRoot + path.sep)) {
    throw new AppError('Invalid evidence storage reference', 400);
  }
  return resolved;
}

export async function validateAndStoreEvidenceFile(
  req: Request
): Promise<StoredEvidenceFile> {
  const file = req.file;
  if (!file) {
    throw new AppError('Evidence file is required.', 400);
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || !hasValidMagicBytes(file.buffer, ext)) {
    throw new AppError(
      'Uploaded evidence content does not match a valid JPG, PNG, or PDF file.',
      400
    );
  }

  const storageKey = `${crypto.randomUUID()}${ext}`;
  const destination = resolvePrivateEvidencePath(storageKey);
  const normalizedMime =
    file.mimetype.toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : file.mimetype.toLowerCase();

  const saved = await savePrivateBinary({
    buffer: file.buffer,
    storageKey,
    originalFileName: path.basename(file.originalname),
    mimeType: normalizedMime,
    sizeBytes: file.size,
    entityType: 'INSPECTION_EVIDENCE',
    ownerUserId: req.user?.id,
    localFallbackPath: destination,
  });

  return {
    storageKey: saved.storageKey,
    storageDriver: saved.storageDriver,
    ...(saved.gridFsFileId ? { gridFsFileId: saved.gridFsFileId } : {}),
    originalName: path.basename(file.originalname),
    mimeType: normalizedMime,
    sizeBytes: file.size,
  };
}

export async function deleteStoredEvidenceFile(storageKey: string): Promise<void> {
  await deletePrivateBinary({
    storageKey,
    extraLocalRoots: [path.resolve(env.UPLOAD_DIR, 'inspection-evidence')],
  });
}

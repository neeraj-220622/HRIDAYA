import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../config/env';
import { AppError } from './error.middleware';

export const MAX_DOCUMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

export interface StoredPrivateDocument {
  documentId: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_BYTES,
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

const rawDocumentFields = upload.fields([
  { name: 'fssaiCertificate', maxCount: 1 },
  { name: 'ownerIdentityProof', maxCount: 1 },
]);

export function uploadRestaurantDocuments(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  rawDocumentFields(req, res, (err: unknown) => {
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

function getUploadedFiles(req: Request): {
  fssaiCertificate: Express.Multer.File;
  ownerIdentityProof: Express.Multer.File;
} {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const fssaiFile = files?.fssaiCertificate?.[0];
  const idProofFile = files?.ownerIdentityProof?.[0];

  if (!fssaiFile || !idProofFile) {
    throw new AppError(
      'Both FSSAI certificate and owner identity proof files are required.',
      400
    );
  }

  return {
    fssaiCertificate: fssaiFile,
    ownerIdentityProof: idProofFile,
  };
}

async function persistPrivateFile(
  file: Express.Multer.File,
  docLabel: 'fssai' | 'identity'
): Promise<StoredPrivateDocument> {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
    throw new AppError(
      'Invalid document type. Only PDF, JPG, and PNG files are permitted.',
      400
    );
  }

  if (file.size <= 0 || file.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new AppError('Document size must be between 1 byte and 5 MB.', 400);
  }

  if (!hasValidMagicBytes(file.buffer, ext)) {
    throw new AppError(
      'Uploaded file content does not match the declared PDF/JPG/PNG format.',
      400
    );
  }

  const restaurantsDir = path.join(env.UPLOAD_DIR, 'restaurants');
  await fs.mkdir(restaurantsDir, { recursive: true });

  const documentId = `doc_${crypto.randomUUID()}`;
  const storageKey = `restaurants/${docLabel}-${crypto.randomUUID()}${ext}`;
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

export async function validateAndStoreRestaurantDocuments(req: Request): Promise<{
  fssaiCertificate: StoredPrivateDocument;
  ownerIdentityProof: StoredPrivateDocument;
}> {
  const { fssaiCertificate, ownerIdentityProof } = getUploadedFiles(req);
  const storedKeys: string[] = [];

  try {
    const storedFssai = await persistPrivateFile(fssaiCertificate, 'fssai');
    storedKeys.push(storedFssai.storageKey);

    const storedIdentity = await persistPrivateFile(ownerIdentityProof, 'identity');
    storedKeys.push(storedIdentity.storageKey);

    return {
      fssaiCertificate: storedFssai,
      ownerIdentityProof: storedIdentity,
    };
  } catch (error) {
    await deleteStoredDocumentFiles(storedKeys);
    throw error;
  }
}

export async function deleteStoredDocumentFiles(storageKeys: string[]): Promise<void> {
  await Promise.all(
    storageKeys.map(async (key) => {
      if (!key) return;
      const target = path.resolve(env.UPLOAD_DIR, key);
      const base = path.resolve(env.UPLOAD_DIR);
      if (!target.startsWith(base + path.sep)) {
        return;
      }
      try {
        await fs.unlink(target);
      } catch {
        // Ignore missing file during cleanup
      }
    })
  );
}

export function resolvePrivateDocumentPath(storageKey: string): string {
  const base = path.resolve(env.UPLOAD_DIR);
  const resolved = path.resolve(base, storageKey);
  if (!resolved.startsWith(base + path.sep)) {
    throw new AppError('Invalid document storage key', 400);
  }
  return resolved;
}

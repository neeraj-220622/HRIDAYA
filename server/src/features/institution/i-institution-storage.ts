import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../../middleware/error.middleware';

export const INSTITUTION_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB per file

export type AllowedDocumentExtension = '.pdf' | '.jpg' | '.png';
export type AllowedDocumentMime = 'application/pdf' | 'image/jpeg' | 'image/png';

export interface ValidatedDocumentUpload {
  safeOriginalName: string;
  extension: AllowedDocumentExtension;
  mimeType: AllowedDocumentMime;
  buffer: Buffer;
  sizeBytes: number;
  sha256: string;
}

export interface StoredPrivateDocumentResult {
  storageKey: string;
  storageDriver: 'LOCAL_PRIVATE';
}

const MIME_TO_EXTENSION: Record<string, AllowedDocumentExtension> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
};

const MIME_CANONICAL_MAP: Record<string, AllowedDocumentMime> = {
  'application/pdf': 'application/pdf',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/png': 'image/png',
};

const EXT_TO_ALLOWED_MIME: Record<string, AllowedDocumentMime[]> = {
  '.pdf': ['application/pdf'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
};

function sanitizeDisplayFileName(rawName: string): string {
  const baseName = path.basename(rawName || 'document');
  const cleaned = baseName
    .replace(/[\r\n\t\0<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'document').slice(0, 120);
}

function matchesMagicBytes(
  mimeType: AllowedDocumentMime,
  buffer: Buffer
): boolean {
  if (mimeType === 'application/pdf') {
    return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mimeType === 'image/png') {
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
  return false;
}

export function validateUploadedDocumentBinary(params: {
  originalFileName: string;
  declaredMimeType: string;
  buffer: Buffer;
}): ValidatedDocumentUpload {
  const rawMime = params.declaredMimeType.trim().toLowerCase();
  const normalizedMime = MIME_CANONICAL_MAP[rawMime];
  const mappedExtension = MIME_TO_EXTENSION[rawMime];

  if (!mappedExtension || !normalizedMime) {
    throw new AppError(
      'Unsupported file type. Please upload a PDF, JPG, or PNG document.',
      400,
      'UNSUPPORTED_DOCUMENT_TYPE'
    );
  }

  const normalizedOriginalExt = path
    .extname(params.originalFileName || '')
    .trim()
    .toLowerCase();

  const allowedMimesForExt = EXT_TO_ALLOWED_MIME[normalizedOriginalExt];
  if (!allowedMimesForExt || !allowedMimesForExt.includes(normalizedMime as AllowedDocumentMime)) {
    throw new AppError(
      'File extension does not match an allowed PDF, JPG, or PNG document type.',
      400,
      'UNSUPPORTED_DOCUMENT_EXTENSION'
    );
  }

  if (params.buffer.length === 0) {
    throw new AppError('Uploaded document file is empty.', 400, 'EMPTY_DOCUMENT');
  }

  if (params.buffer.length > INSTITUTION_DOCUMENT_MAX_BYTES) {
    throw new AppError(
      'Document exceeds the 5 MB per-file size limit.',
      400,
      'DOCUMENT_TOO_LARGE'
    );
  }

  if (!matchesMagicBytes(normalizedMime as AllowedDocumentMime, params.buffer)) {
    throw new AppError(
      'File contents do not match a valid PDF, JPG, or PNG file.',
      400,
      'INVALID_DOCUMENT_SIGNATURE'
    );
  }

  return {
    safeOriginalName: sanitizeDisplayFileName(params.originalFileName),
    extension: mappedExtension,
    mimeType: normalizedMime as AllowedDocumentMime,
    buffer: params.buffer,
    sizeBytes: params.buffer.length,
    sha256: crypto.createHash('sha256').update(params.buffer).digest('hex'),
  };
}

/**
 * Private document storage abstraction.
 *
 * Current implementation stores verified files on the server's private local
 * filesystem (outside Express static directories, served strictly through an
 * authenticated ownership-checked endpoint). Before multi-instance production
 * deployment, replace with a private cloud object-storage driver (S3/GCS/R2).
 */
export function resolvePrivateStorageDirectory(): string {
  const configuredDir = process.env.INSTITUTION_PRIVATE_STORAGE_DIR?.trim();
  if (configuredDir) {
    return path.resolve(configuredDir);
  }
  return path.resolve(process.cwd(), 'storage', 'private', 'institutions');
}

function resolveSafeStoragePath(storageKey: string): string {
  const baseDir = resolvePrivateStorageDirectory();
  const safeBaseName = path.basename(storageKey);

  if (!safeBaseName || safeBaseName !== storageKey || storageKey.includes('..')) {
    throw new AppError('Invalid document storage reference', 400);
  }

  const targetPath = path.resolve(baseDir, safeBaseName);
  const relative = path.relative(baseDir, targetPath);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new AppError('Invalid document storage path', 400);
  }

  return targetPath;
}

export async function savePrivateInstitutionDocument(
  upload: ValidatedDocumentUpload
): Promise<StoredPrivateDocumentResult> {
  const baseDir = resolvePrivateStorageDirectory();
  await fs.mkdir(baseDir, { recursive: true });

  const storageKey = `${crypto.randomUUID()}${upload.extension}`;
  const targetPath = resolveSafeStoragePath(storageKey);

  await fs.writeFile(targetPath, upload.buffer, { flag: 'wx' });

  return {
    storageKey,
    storageDriver: 'LOCAL_PRIVATE',
  };
}

export async function readPrivateInstitutionDocument(
  storageKey: string
): Promise<Buffer> {
  const targetPath = resolveSafeStoragePath(storageKey);
  try {
    return await fs.readFile(targetPath);
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 'ENOENT'
    ) {
      throw new AppError('Stored document file could not be found', 404);
    }
    throw error;
  }
}

export async function deletePrivateInstitutionDocument(
  storageKey: string
): Promise<void> {
  const targetPath = resolveSafeStoragePath(storageKey);
  try {
    await fs.unlink(targetPath);
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 'ENOENT'
    ) {
      return;
    }
    throw error;
  }
}

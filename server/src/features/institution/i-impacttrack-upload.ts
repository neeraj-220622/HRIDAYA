import crypto from 'node:crypto';
import path from 'node:path';
import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { deletePrivateBinary, savePrivateBinary } from '../../services/privateDocumentStorage.service';
import { IMPACT_EVIDENCE_CATEGORIES, ImpactEvidenceCategory } from './i-impacttrack.models';

export const MAX_IMPACT_EVIDENCE_BYTES = 5 * 1024 * 1024;

const MIME_BY_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMPACT_EVIDENCE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = file.mimetype.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.mimetype.toLowerCase();
    if (!MIME_BY_EXTENSION[ext] || MIME_BY_EXTENSION[ext] !== mime) {
      callback(new AppError('Evidence must be a matching JPG, PNG, or PDF file.', 400, 'INVALID_EVIDENCE_TYPE'));
      return;
    }
    callback(null, true);
  },
});

export function parseImpactEvidenceUpload(req: Request, res: Response, next: NextFunction): void {
  uploader.single('evidenceFile')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(new AppError(error.code === 'LIMIT_FILE_SIZE' ? 'Evidence must not exceed 5 MB.' : 'Invalid evidence upload.', 400, 'INVALID_EVIDENCE_UPLOAD'));
      return;
    }
    next(error);
  });
}

function hasValidSignature(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === 'application/pdf') return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (mimeType === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return false;
}

export async function validateAndStoreImpactEvidence(params: {
  req: Request;
  category: ImpactEvidenceCategory;
  institutionId?: string;
  donationId?: string;
  reportId?: string;
  partnerId?: string;
  donorVisible?: boolean;
}) {
  const file = params.req.file;
  if (!file || !params.req.user?.id) throw new AppError('Evidence file and authenticated uploader are required.', 400, 'EVIDENCE_REQUIRED');
  if (!IMPACT_EVIDENCE_CATEGORIES.includes(params.category)) throw new AppError('Invalid evidence category.', 400, 'INVALID_EVIDENCE_CATEGORY');
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mimeType = file.mimetype.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.mimetype.toLowerCase();
  if (MIME_BY_EXTENSION[ext] !== mimeType || !hasValidSignature(file.buffer, mimeType)) {
    throw new AppError('Evidence contents do not match a valid JPG, PNG, or PDF file.', 400, 'INVALID_EVIDENCE_SIGNATURE');
  }

  const storageKey = `impacttrack/${crypto.randomUUID()}${ext === '.jpeg' ? '.jpg' : ext}`;
  const saved = await savePrivateBinary({
    buffer: file.buffer,
    storageKey,
    originalFileName: path.basename(file.originalname).replace(/[\r\n\0]/g, '_').slice(0, 120),
    mimeType,
    sizeBytes: file.size,
    sha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
    entityType: 'IMPACTTRACK_EVIDENCE',
    category: params.category,
    ownerUserId: params.req.user.id,
    localFallbackPath: path.resolve(env.UPLOAD_DIR, 'impacttrack-private', storageKey.replace(/^impacttrack\//, '')),
  });
  return {
    storageKey: saved.storageKey,
    storageDriver: saved.storageDriver,
    ...(saved.gridFsFileId ? { gridFsFileId: saved.gridFsFileId } : {}),
    originalFileName: path.basename(file.originalname).replace(/[\r\n\0]/g, '_').slice(0, 120),
    mimeType,
    sizeBytes: file.size,
    sha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
    uploaderUserId: params.req.user.id,
    category: params.category,
    institutionId: params.institutionId,
    donationId: params.donationId,
    reportId: params.reportId,
    partnerId: params.partnerId,
    donorVisible: Boolean(params.donorVisible),
  };
}

export async function deleteImpactEvidenceBinary(ref: { storageKey?: string; gridFsFileId?: string }) {
  await deletePrivateBinary({ storageKey: ref.storageKey, gridFsFileId: ref.gridFsFileId });
}

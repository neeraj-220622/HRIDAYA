import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import type { Response } from 'express';
import mongoose, { Types } from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../middleware/error.middleware';

export const PRIVATE_DOCUMENTS_BUCKET_NAME = 'private_documents';

export type PrivateStorageDriver = 'GRIDFS' | 'LOCAL_PRIVATE';
export type PrivateBinaryEntityType =
  | 'INSTITUTION'
  | 'RESTAURANT'
  | 'INSPECTION_EVIDENCE'
  | 'IMPACTTRACK_EVIDENCE'
  | 'DONATION_RECEIPT';

export interface SavePrivateBinaryParams {
  buffer: Buffer;
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  entityType: PrivateBinaryEntityType;
  category?: string;
  ownerUserId?: string;
  localFallbackPath?: string;
}

export interface StoredBinaryLocation {
  storageKey: string;
  storageDriver: PrivateStorageDriver;
  gridFsFileId?: string;
}

export interface PrivateBinaryLookupParams {
  gridFsFileId?: string | Types.ObjectId | null;
  storageKey?: string | null;
  originalFileName?: string;
  extraLocalRoots?: string[];
}

export type ResolvedPrivateBinary =
  | {
      source: 'GRIDFS';
      stream: NodeJS.ReadableStream;
      sizeBytes: number;
    }
  | {
      source: 'LOCAL_FILE';
      filePath: string;
      sizeBytes: number;
    };

export interface GridFsBinaryIndex {
  byId: Set<string>;
  byStorageKey: Set<string>;
}

interface GridFsFileDoc {
  _id: Types.ObjectId;
  length?: number;
  filename?: string;
  contentType?: string;
  metadata?: {
    storageKey?: string;
    [key: string]: unknown;
  };
}

export function isGridFsReady(): boolean {
  return (
    mongoose.connection.readyState === 1 &&
    Boolean(mongoose.connection.db) &&
    typeof mongoose.mongo?.GridFSBucket === 'function'
  );
}

export function getPrivateDocumentsBucket() {
  if (!mongoose.connection.db) {
    throw new Error('MongoDB connection db handle is unavailable for GridFS');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: PRIVATE_DOCUMENTS_BUCKET_NAME,
  });
}

export function sanitizePrivateStorageKey(storageKey: string): string {
  const normalized = storageKey
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim();

  if (
    !normalized ||
    normalized.includes('..') ||
    /^[a-zA-Z]:/.test(normalized)
  ) {
    throw new AppError('Invalid private storage reference', 400);
  }

  return normalized;
}

export function getDefaultLocalPrivateRoots(extraRoots: string[] = []): string[] {
  const rawRoots = [
    ...extraRoots,
    process.env.INSTITUTION_PRIVATE_STORAGE_DIR?.trim(),
    env.PRIVATE_STORAGE_DIR,
    env.UPLOAD_DIR,
    path.join(env.UPLOAD_DIR, 'inspection-evidence'),
    path.join(env.UPLOAD_DIR, 'impacttrack-private'),
    path.resolve(process.cwd(), 'storage', 'private', 'institutions'),
    path.resolve(process.cwd(), 'server', 'storage', 'private', 'institutions'),
    path.resolve(process.cwd(), 'storage', 'private'),
    path.resolve(process.cwd(), 'uploads', 'private'),
    path.resolve(process.cwd(), 'uploads'),
    path.resolve(__dirname, '../../storage/private/institutions'),
    path.resolve(__dirname, '../../../storage/private/institutions'),
    path.resolve(__dirname, '../../../storage/private'),
    path.resolve(__dirname, '../../../uploads/private'),
    path.resolve(__dirname, '../../../uploads'),
  ].filter((root): root is string => Boolean(root));

  return Array.from(new Set(rawRoots.map((root) => path.resolve(root))));
}

export function resolveLocalPrivateFilePaths(
  storageKey: string,
  extraRoots: string[] = []
): string[] {
  const sanitizedKey = sanitizePrivateStorageKey(storageKey);
  const baseName = path.posix.basename(sanitizedKey);
  const keyVariants =
    baseName !== sanitizedKey ? [sanitizedKey, baseName] : [sanitizedKey];
  const roots = getDefaultLocalPrivateRoots(extraRoots);
  const candidates: string[] = [];

  for (const root of roots) {
    for (const keyVariant of keyVariants) {
      const candidate = path.resolve(root, keyVariant);
      const relative = path.relative(root, candidate);
      if (
        relative &&
        !relative.startsWith('..') &&
        !path.isAbsolute(relative)
      ) {
        candidates.push(candidate);
      }
    }
  }

  return Array.from(new Set(candidates));
}

export function resolveLocalPrivateFilePath(
  storageKey: string,
  extraRoots: string[] = []
): string | null {
  const candidates = resolveLocalPrivateFilePaths(storageKey, extraRoots);
  for (const candidate of candidates) {
    try {
      const stat = fs.statSync(candidate);
      if (stat.isFile() && stat.size >= 3) {
        return candidate;
      }
    } catch {
      // Continue checking remaining storage roots
    }
  }
  return null;
}

function normalizeObjectIdString(
  id?: string | Types.ObjectId | null
): string | null {
  if (!id) return null;
  const raw = typeof id === 'string' ? id.trim() : id.toString();
  return Types.ObjectId.isValid(raw) ? raw : null;
}

async function findGridFsFile(
  params: Pick<PrivateBinaryLookupParams, 'gridFsFileId' | 'storageKey'>
): Promise<GridFsFileDoc | null> {
  if (!isGridFsReady()) {
    return null;
  }

  const bucket = getPrivateDocumentsBucket();
  const objectIdStr = normalizeObjectIdString(params.gridFsFileId);

  if (objectIdStr) {
    const docs = (await bucket
      .find({ _id: new Types.ObjectId(objectIdStr) })
      .limit(1)
      .toArray()) as GridFsFileDoc[];
    if (docs.length > 0 && (docs[0].length ?? 0) > 0) {
      return docs[0];
    }
  }

  if (params.storageKey && params.storageKey.trim()) {
    const sanitizedKey = sanitizePrivateStorageKey(params.storageKey);
    const docs = (await bucket
      .find({
        $or: [
          { 'metadata.storageKey': sanitizedKey },
          { filename: sanitizedKey },
        ],
      })
      .sort({ uploadDate: -1 })
      .limit(1)
      .toArray()) as GridFsFileDoc[];

    if (docs.length > 0 && (docs[0].length ?? 0) > 0) {
      return docs[0];
    }
  }

  return null;
}

export async function listGridFsStoredBinaryIndex(): Promise<GridFsBinaryIndex> {
  const byId = new Set<string>();
  const byStorageKey = new Set<string>();

  if (!isGridFsReady()) {
    return { byId, byStorageKey };
  }

  try {
    const bucket = getPrivateDocumentsBucket();
    const docs = (await bucket
      .find(
        { length: { $gt: 0 } },
        { projection: { _id: 1, filename: 1, 'metadata.storageKey': 1 } }
      )
      .toArray()) as GridFsFileDoc[];

    for (const doc of docs) {
      byId.add(doc._id.toString());
      if (typeof doc.metadata?.storageKey === 'string' && doc.metadata.storageKey) {
        byStorageKey.add(doc.metadata.storageKey);
      }
      if (typeof doc.filename === 'string' && doc.filename) {
        byStorageKey.add(doc.filename);
      }
    }
  } catch {
    // Graceful empty index if bucket query fails
  }

  return { byId, byStorageKey };
}

export function isBinaryPresentInIndex(
  index: GridFsBinaryIndex,
  params: {
    gridFsFileId?: string | Types.ObjectId | null;
    storageKey?: string | null;
    extraLocalRoots?: string[];
  }
): boolean {
  const idStr = normalizeObjectIdString(params.gridFsFileId);
  if (idStr && index.byId.has(idStr)) {
    return true;
  }

  if (params.storageKey && params.storageKey.trim()) {
    try {
      const cleanKey = sanitizePrivateStorageKey(params.storageKey);
      if (index.byStorageKey.has(cleanKey)) {
        return true;
      }
      return Boolean(
        resolveLocalPrivateFilePath(cleanKey, params.extraLocalRoots)
      );
    } catch {
      return false;
    }
  }

  return false;
}

export async function savePrivateBinary(
  params: SavePrivateBinaryParams
): Promise<StoredBinaryLocation> {
  const sanitizedKey = sanitizePrivateStorageKey(params.storageKey);

  if (params.buffer.length <= 0) {
    throw new AppError('Uploaded document file is empty.', 400, 'EMPTY_DOCUMENT');
  }

  if (isGridFsReady()) {
    const bucket = getPrivateDocumentsBucket();
    const gridFsFileId = await new Promise<string>((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(sanitizedKey, {
        contentType: params.mimeType,
        metadata: {
          storageKey: sanitizedKey,
          originalFileName: params.originalFileName,
          mimeType: params.mimeType,
          sizeBytes: params.sizeBytes,
          ...(params.sha256 ? { sha256: params.sha256 } : {}),
          entityType: params.entityType,
          ...(params.category ? { category: params.category } : {}),
          ...(params.ownerUserId ? { ownerUserId: params.ownerUserId } : {}),
        },
      });

      uploadStream.once('error', reject);
      uploadStream.once('finish', () => {
        resolve(uploadStream.id.toString());
      });
      uploadStream.end(params.buffer);
    });

    return {
      storageKey: sanitizedKey,
      storageDriver: 'GRIDFS',
      gridFsFileId,
    };
  }

  if (!params.localFallbackPath) {
    throw new AppError(
      'Private document storage service is unavailable.',
      503,
      'DOCUMENT_STORAGE_UNAVAILABLE'
    );
  }

  await fsPromises.mkdir(path.dirname(params.localFallbackPath), {
    recursive: true,
  });
  await fsPromises.writeFile(params.localFallbackPath, params.buffer, {
    mode: 0o600,
  });

  return {
    storageKey: sanitizedKey,
    storageDriver: 'LOCAL_PRIVATE',
  };
}

export async function checkGridFsBinaryExists(
  params: Pick<PrivateBinaryLookupParams, 'gridFsFileId' | 'storageKey'>
): Promise<boolean> {
  return Boolean(await findGridFsFile(params));
}

export async function checkPrivateBinaryExists(
  params: PrivateBinaryLookupParams
): Promise<boolean> {
  const gridFile = await findGridFsFile(params);
  if (gridFile) {
    return true;
  }

  if (params.storageKey && params.storageKey.trim()) {
    try {
      return Boolean(
        resolveLocalPrivateFilePath(params.storageKey, params.extraLocalRoots)
      );
    } catch {
      return false;
    }
  }

  return false;
}

function buildMissingBinaryError(
  params: PrivateBinaryLookupParams
): AppError {
  const displayName =
    params.originalFileName ||
    (params.storageKey ? path.basename(params.storageKey) : 'document');
  const keyLabel = params.storageKey ?? 'unknown storage reference';

  return new AppError(
    `Private document "${displayName}" exists in MongoDB metadata, but its binary file (${keyLabel}) is not present in shared storage or on this server host.`,
    404,
    'DOCUMENT_FILE_MISSING'
  );
}

export async function readPrivateBinaryBuffer(
  params: PrivateBinaryLookupParams
): Promise<Buffer> {
  const gridFile = await findGridFsFile(params);
  if (gridFile) {
    const bucket = getPrivateDocumentsBucket();
    const chunks: Buffer[] = [];
    return await new Promise<Buffer>((resolve, reject) => {
      const downloadStream = bucket.openDownloadStream(gridFile._id);
      downloadStream.on('data', (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      downloadStream.once('error', reject);
      downloadStream.once('end', () => {
        resolve(Buffer.concat(chunks));
      });
    });
  }

  if (params.storageKey && params.storageKey.trim()) {
    const localPath = resolveLocalPrivateFilePath(
      params.storageKey,
      params.extraLocalRoots
    );
    if (localPath) {
      return fsPromises.readFile(localPath);
    }
  }

  throw buildMissingBinaryError(params);
}

export async function openPrivateBinaryForDelivery(
  params: PrivateBinaryLookupParams
): Promise<ResolvedPrivateBinary> {
  const gridFile = await findGridFsFile(params);
  if (gridFile) {
    const bucket = getPrivateDocumentsBucket();
    return {
      source: 'GRIDFS',
      stream: bucket.openDownloadStream(gridFile._id),
      sizeBytes: Number(gridFile.length ?? 0),
    };
  }

  if (params.storageKey && params.storageKey.trim()) {
    const localPath = resolveLocalPrivateFilePath(
      params.storageKey,
      params.extraLocalRoots
    );
    if (localPath) {
      const stat = await fsPromises.stat(localPath);
      return {
        source: 'LOCAL_FILE',
        filePath: localPath,
        sizeBytes: stat.size,
      };
    }
  }

  throw buildMissingBinaryError(params);
}

function safeHeaderFilename(fileName: string): string {
  return fileName.replace(/[\r\n"]/g, '').trim() || 'document';
}

export function sendPrivateBinaryResponse(
  res: Response,
  payload: {
    binary: ResolvedPrivateBinary;
    mimeType: string;
    fileName: string;
  }
): void {
  res.setHeader('Content-Type', payload.mimeType);
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${safeHeaderFilename(payload.fileName)}"`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  if (payload.binary.sizeBytes > 0) {
    res.setHeader('Content-Length', String(payload.binary.sizeBytes));
  }

  if (payload.binary.source === 'GRIDFS') {
    payload.binary.stream.once('error', (err) => {
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message:
            err instanceof Error
              ? err.message
              : 'Unable to stream private document.',
        });
      } else {
        res.destroy(err);
      }
    });
    payload.binary.stream.pipe(res);
    return;
  }

  res.sendFile(payload.binary.filePath);
}

export async function deletePrivateBinary(
  params: Pick<
    PrivateBinaryLookupParams,
    'gridFsFileId' | 'storageKey' | 'extraLocalRoots'
  >
): Promise<void> {
  if (isGridFsReady()) {
    const bucket = getPrivateDocumentsBucket();
    const idStr = normalizeObjectIdString(params.gridFsFileId);
    if (idStr) {
      try {
        await bucket.delete(new Types.ObjectId(idStr));
      } catch {
        // Ignore absent GridFS object
      }
    }

    if (params.storageKey && params.storageKey.trim()) {
      try {
        const sanitizedKey = sanitizePrivateStorageKey(params.storageKey);
        const matches = (await bucket
          .find({
            $or: [
              { 'metadata.storageKey': sanitizedKey },
              { filename: sanitizedKey },
            ],
          })
          .toArray()) as GridFsFileDoc[];
        await Promise.all(
          matches.map((m) => bucket.delete(m._id).catch(() => undefined))
        );
      } catch {
        // Ignore invalid key / missing GridFS entry
      }
    }
  }

  if (params.storageKey && params.storageKey.trim()) {
    let candidates: string[] = [];
    try {
      candidates = resolveLocalPrivateFilePaths(
        params.storageKey,
        params.extraLocalRoots
      );
    } catch {
      candidates = [];
    }

    await Promise.all(
      candidates.map(async (filePath) => {
        try {
          await fsPromises.unlink(filePath);
        } catch {
          // Ignore absent local files
        }
      })
    );
  }
}

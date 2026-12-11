import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from 'dotenv';
import mongoose from 'mongoose';
import { InstitutionDocumentModel } from '../features/institution/i-institution-document.model';
import { validateUploadedDocumentBinary } from '../features/institution/i-institution-storage';
import { InspectionEvidence } from '../models/inspection.model';
import { Restaurant } from '../models/restaurant.model';
import {
  checkGridFsBinaryExists,
  readPrivateBinaryBuffer,
  resolveLocalPrivateFilePath,
  savePrivateBinary,
} from '../services/privateDocumentStorage.service';

config({ path: path.resolve(__dirname, '../../.env') });

function hasValidMagicBytes(buffer: Buffer, mimeType: string): boolean {
  const mime = mimeType.toLowerCase();
  if (mime === 'application/pdf') {
    return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mime === 'image/png') {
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

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const uri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.MONGODB_DB_NAME?.trim() || 'hridaya_db';

  if (!uri) {
    throw new Error('MONGODB_URI is not configured in server/.env');
  }

  await mongoose.connect(uri, { dbName });
  const connectedDbName = mongoose.connection.db?.databaseName ?? 'unknown';
  console.log(
    JSON.stringify({
      event: 'connected',
      database: connectedDbName,
      dryRun,
    })
  );

  const summary = {
    institutionDocs: { recovered: 0, alreadyInGridFs: 0, missing: 0, corrupt: 0 },
    restaurantDocs: { recovered: 0, alreadyInGridFs: 0, missing: 0, corrupt: 0 },
    evidenceDocs: { recovered: 0, alreadyInGridFs: 0, missing: 0, corrupt: 0 },
  };

  // 1. Institution documents
  const instDocs = await InstitutionDocumentModel.find({})
    .select('+storageKey +gridFsFileId')
    .lean();

  for (const doc of instDocs) {
    const id = doc._id.toString();
    const gridFsId = (doc as { gridFsFileId?: string }).gridFsFileId;
    const existsInGridFs =
      gridFsId &&
      (await checkGridFsBinaryExists({
        gridFsFileId: gridFsId,
        storageKey: doc.storageKey,
      }));

    if (existsInGridFs || (doc.storageDriver === 'GRIDFS' && gridFsId)) {
      summary.institutionDocs.alreadyInGridFs += 1;
      console.log(`[INSTITUTION][ALREADY_GRIDFS] ${doc.originalFileName} (${doc.storageKey})`);
      continue;
    }

    const localPath = doc.storageKey ? resolveLocalPrivateFilePath(doc.storageKey) : null;
    if (!localPath) {
      summary.institutionDocs.missing += 1;
      console.log(`[INSTITUTION][MISSING] ${doc.originalFileName} (${doc.storageKey})`);
      continue;
    }

    const buffer = await fs.readFile(localPath);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    try {
      validateUploadedDocumentBinary({
        originalFileName: doc.originalFileName,
        declaredMimeType: doc.mimeType,
        buffer,
      });
    } catch (err) {
      summary.institutionDocs.corrupt += 1;
      console.log(
        `[INSTITUTION][CORRUPT] ${doc.originalFileName} (${doc.storageKey}): ${
          err instanceof Error ? err.message : 'invalid binary'
        }`
      );
      continue;
    }

    if (doc.sha256 && sha256 !== doc.sha256) {
      summary.institutionDocs.corrupt += 1;
      console.log(
        `[INSTITUTION][SHA_MISMATCH] ${doc.originalFileName} (${doc.storageKey})`
      );
      continue;
    }

    if (!dryRun) {
      const saved = await savePrivateBinary({
        buffer,
        storageKey: doc.storageKey,
        originalFileName: doc.originalFileName,
        mimeType: doc.mimeType,
        sizeBytes: buffer.length,
        sha256,
        entityType: 'INSTITUTION',
        category: doc.category,
        ownerUserId: doc.ownerUserId?.toString(),
      });

      const readBack = await readPrivateBinaryBuffer({
        gridFsFileId: saved.gridFsFileId,
        storageKey: saved.storageKey,
      });
      const verifySha = crypto.createHash('sha256').update(readBack).digest('hex');
      if (verifySha !== sha256) {
        throw new Error(`GridFS integrity mismatch for ${doc.originalFileName}`);
      }

      await InstitutionDocumentModel.updateOne(
        { _id: id },
        {
          $set: {
            storageDriver: 'GRIDFS',
            gridFsFileId: saved.gridFsFileId,
          },
        }
      );
      console.log(
        `[INSTITUTION][RECOVERED] ${doc.originalFileName} (${doc.storageKey}) -> gridFsFileId=${saved.gridFsFileId} size=${buffer.length}`
      );
    } else {
      console.log(
        `[INSTITUTION][DRY_RUN_RECOVERABLE] ${doc.originalFileName} (${doc.storageKey}) size=${buffer.length}`
      );
    }
    summary.institutionDocs.recovered += 1;
  }

  // 2. Restaurant private documents
  const restaurants = await Restaurant.find({})
    .select('+privateDocuments')
    .lean();

  for (const rest of restaurants) {
    const slots = [
      {
        slot: 'fssaiCertificate' as const,
        category: 'FSSAI_CERTIFICATE',
        meta: rest.privateDocuments?.fssaiCertificate,
      },
      {
        slot: 'ownerIdentityProof' as const,
        category: 'OWNER_IDENTITY_PROOF',
        meta: rest.privateDocuments?.ownerIdentityProof,
      },
    ];

    for (const item of slots) {
      const meta = item.meta;
      if (!meta) continue;

      const existsInGridFs =
        meta.gridFsFileId &&
        (await checkGridFsBinaryExists({
          gridFsFileId: meta.gridFsFileId,
          storageKey: meta.storageKey,
        }));

      if (existsInGridFs || (meta.storageDriver === 'GRIDFS' && meta.gridFsFileId)) {
        summary.restaurantDocs.alreadyInGridFs += 1;
        console.log(
          `[RESTAURANT][ALREADY_GRIDFS] ${rest.restaurantName} :: ${meta.originalName} (${meta.storageKey})`
        );
        continue;
      }

      const localPath = meta.storageKey
        ? resolveLocalPrivateFilePath(meta.storageKey)
        : null;
      if (!localPath) {
        summary.restaurantDocs.missing += 1;
        console.log(
          `[RESTAURANT][MISSING] ${rest.restaurantName} :: ${meta.originalName} (${meta.storageKey}) expectedSize=${meta.sizeBytes}`
        );
        continue;
      }

      const buffer = await fs.readFile(localPath);
      if (
        buffer.length <= 0 ||
        (meta.sizeBytes > 0 && buffer.length !== meta.sizeBytes) ||
        !hasValidMagicBytes(buffer, meta.mimeType)
      ) {
        summary.restaurantDocs.corrupt += 1;
        console.log(
          `[RESTAURANT][CORRUPT_OR_STUB] ${rest.restaurantName} :: ${meta.originalName} (${meta.storageKey}) diskSize=${buffer.length} expectedSize=${meta.sizeBytes}`
        );
        continue;
      }

      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      if (!dryRun) {
        const saved = await savePrivateBinary({
          buffer,
          storageKey: meta.storageKey,
          originalFileName: meta.originalName,
          mimeType: meta.mimeType,
          sizeBytes: buffer.length,
          sha256,
          entityType: 'RESTAURANT',
          category: item.category,
          ownerUserId: rest.userId?.toString(),
        });

        await Restaurant.updateOne(
          { _id: rest._id },
          {
            $set: {
              [`privateDocuments.${item.slot}.storageDriver`]: 'GRIDFS',
              [`privateDocuments.${item.slot}.gridFsFileId`]: saved.gridFsFileId,
            },
          }
        );
        console.log(
          `[RESTAURANT][RECOVERED] ${rest.restaurantName} :: ${meta.originalName} -> gridFsFileId=${saved.gridFsFileId}`
        );
      } else {
        console.log(
          `[RESTAURANT][DRY_RUN_RECOVERABLE] ${rest.restaurantName} :: ${meta.originalName} size=${buffer.length}`
        );
      }
      summary.restaurantDocs.recovered += 1;
    }
  }

  // 3. Inspection evidence
  const evidenceItems = await InspectionEvidence.find({})
    .select('+storageKey')
    .lean();

  for (const ev of evidenceItems) {
    const existsInGridFs = await checkGridFsBinaryExists({
      storageKey: ev.storageKey,
    });
    if (existsInGridFs) {
      summary.evidenceDocs.alreadyInGridFs += 1;
      continue;
    }

    const localPath = resolveLocalPrivateFilePath(ev.storageKey);
    if (!localPath) {
      summary.evidenceDocs.missing += 1;
      console.log(`[EVIDENCE][MISSING] ${ev.originalName} (${ev.storageKey})`);
      continue;
    }

    const buffer = await fs.readFile(localPath);
    if (buffer.length <= 0 || !hasValidMagicBytes(buffer, ev.mimeType)) {
      summary.evidenceDocs.corrupt += 1;
      continue;
    }

    if (!dryRun) {
      await savePrivateBinary({
        buffer,
        storageKey: ev.storageKey,
        originalFileName: ev.originalName,
        mimeType: ev.mimeType,
        sizeBytes: buffer.length,
        entityType: 'INSPECTION_EVIDENCE',
        category: ev.category,
        ownerUserId: ev.officerId?.toString(),
      });
      console.log(`[EVIDENCE][RECOVERED] ${ev.originalName} (${ev.storageKey})`);
    }
    summary.evidenceDocs.recovered += 1;
  }

  console.log(JSON.stringify({ event: 'summary', summary }, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => undefined);
  });

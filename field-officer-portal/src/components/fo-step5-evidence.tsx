import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  FileImage,
  FileText,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { parseApiError } from '../services/api';
import {
  deleteVisitEvidence,
  fetchEvidenceBlob,
  uploadVisitEvidence,
} from '../services/fieldOfficer.service';
import type { EvidenceCategory, EvidenceItem } from '../types/fieldOfficer';

const EVIDENCE_CATEGORIES: ReadonlyArray<{
  value: EvidenceCategory;
  label: string;
}> = [
  { value: 'EXTERIOR', label: 'Institution Exterior' },
  { value: 'NAME_BOARD', label: 'Name Board' },
  { value: 'FACILITIES', label: 'Facilities' },
  { value: 'ACCOMMODATION', label: 'Accommodation' },
  { value: 'DINING_KITCHEN', label: 'Dining / Kitchen' },
  { value: 'SANITATION', label: 'Sanitation' },
  { value: 'SAFETY', label: 'Safety Arrangements' },
  { value: 'OTHER', label: 'Other Relevant Evidence' },
];

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf',
]);
const MAX_BYTES = 5 * 1024 * 1024;

export function Step5EvidenceSection({
  visitId,
  uploadedEvidence,
  onEvidenceChange,
}: {
  visitId: string;
  uploadedEvidence: EvidenceItem[];
  onEvidenceChange: (next: EvidenceItem[]) => void;
}) {
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<Record<string, string>>({});
  const [uploadedPreviews, setUploadedPreviews] = useState<Record<string, string>>({});
  const [category, setCategory] = useState<EvidenceCategory>('EXTERIOR');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  // Fetch authenticated thumbnails for uploaded image evidence
  useEffect(() => {
    let cancelled = false;

    const loadThumbnails = async () => {
      for (const ev of uploadedEvidence) {
        if (!ev.mimeType.startsWith('image/') || uploadedPreviews[ev.id]) {
          continue;
        }
        try {
          const blob = await fetchEvidenceBlob(visitId, ev.id);
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          setUploadedPreviews((prev) => ({ ...prev, [ev.id]: url }));
        } catch {
          // Ignore thumbnail fetch failure; filename still renders
        }
      }
    };

    void loadThumbnails();
    return () => {
      cancelled = true;
    };
  }, [uploadedEvidence, visitId, uploadedPreviews]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(pendingPreviews).forEach((u) => URL.revokeObjectURL(u));
      Object.values(uploadedPreviews).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleSelectFiles = (fileList: FileList | null) => {
    setUploadError(null);
    setUploadSuccess(null);
    if (!fileList || fileList.length === 0) return;

    const accepted: File[] = [];
    const newPreviews: Record<string, string> = {};

    for (const file of Array.from(fileList)) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setUploadError(
          `Unsupported file "${file.name}". Only JPG, PNG, and PDF files are permitted.`
        );
        continue;
      }
      if (file.size > MAX_BYTES) {
        setUploadError(`"${file.name}" exceeds the 5 MB file size limit.`);
        continue;
      }
      accepted.push(file);
      if (file.type.startsWith('image/')) {
        newPreviews[`${file.name}-${file.size}-${file.lastModified}`] =
          URL.createObjectURL(file);
      }
    }

    if (accepted.length > 0) {
      setPendingFiles((prev) => [...prev, ...accepted]);
      setPendingPreviews((prev) => ({ ...prev, ...newPreviews }));
    }
  };

  const removePendingFile = (index: number) => {
    const target = pendingFiles[index];
    if (target) {
      const key = `${target.name}-${target.size}-${target.lastModified}`;
      if (pendingPreviews[key]) {
        URL.revokeObjectURL(pendingPreviews[key]);
      }
    }
    setPendingFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUploadAll = async () => {
    setUploadError(null);
    setUploadSuccess(null);

    if (pendingFiles.length === 0) {
      setUploadError('Please select at least one photo or PDF before uploading.');
      return;
    }
    if (description.trim().length < 3) {
      setUploadError('Please enter a brief evidence description (at least 3 characters).');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    const remaining: File[] = [...pendingFiles];
    let updatedList = [...uploadedEvidence];

    try {
      for (let i = 0; i < pendingFiles.length; i++) {
        const file = pendingFiles[i];
        const key = `${file.name}-${file.size}-${file.lastModified}`;

        const uploaded = await uploadVisitEvidence(
          visitId,
          file,
          category,
          description.trim(),
          (pct) => {
            const overall = Math.round(
              ((i + pct / 100) / pendingFiles.length) * 100
            );
            setUploadProgress(overall);
          }
        );
        updatedList = [uploaded, ...updatedList];
        if (pendingPreviews[key]) {
          URL.revokeObjectURL(pendingPreviews[key]);
        }
        remaining.shift();
      }

      onEvidenceChange(updatedList);
      setPendingFiles([]);
      setDescription('');
      setUploadSuccess(
        `${pendingFiles.length} evidence file(s) uploaded and linked to this visit.`
      );
    } catch (err) {
      onEvidenceChange(updatedList);
      setPendingFiles(remaining);
      setUploadError(
        parseApiError(
          err,
          'Evidence upload failed. Please check the file and retry.'
        )
      );
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleOpenUploadedPdf = async (ev: EvidenceItem) => {
    try {
      const blob = await fetchEvidenceBlob(visitId, ev.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (err) {
      setUploadError(parseApiError(err, 'Unable to open uploaded document.'));
    }
  };

  const handleRemoveUploaded = async (evidenceId: string) => {
    setUploadError(null);
    setUploadSuccess(null);
    try {
      await deleteVisitEvidence(visitId, evidenceId);
      if (uploadedPreviews[evidenceId]) {
        URL.revokeObjectURL(uploadedPreviews[evidenceId]);
      }
      onEvidenceChange(uploadedEvidence.filter((e) => e.id !== evidenceId));
    } catch (err) {
      setUploadError(parseApiError(err, 'Unable to remove evidence item.'));
    }
  };

  return (
    <div className="space-y-4">
      {/* 2. Evidence Upload */}
      <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-display text-lg text-[#2B1A12]">
          <Camera className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
          <span>Evidence Upload</span>
        </h3>

        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#B85F38]/35 bg-[#FCF4EE] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#5F4336]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
          <span>
            Please avoid capturing identifiable photographs of children, elderly
            residents, identity documents or sensitive personal records unless strictly
            necessary and appropriately authorised.
          </span>
        </div>

        {uploadError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-3.5 py-2.5 text-xs text-[#A8382A]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{uploadError}</span>
          </div>
        )}

        {uploadSuccess && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#B85F38]/40 bg-[#FCF4EE] px-3.5 py-2.5 text-xs font-semibold text-[#3A2016]"
          >
            <CheckCircle2 className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            <span>{uploadSuccess}</span>
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[#8A6A5C]">
              Evidence Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EvidenceCategory)}
              className="mt-1 h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs font-semibold text-[#2B1A12]"
            >
              {EVIDENCE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#8A6A5C]">
              Description *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Main entrance name board"
              className="mt-1 h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
            />
          </div>
        </div>

        <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D9C0B0] bg-[#FCF4EE] p-4 text-center hover:border-[#B85F38]">
          <Camera className="h-6 w-6 text-[#B85F38]" aria-hidden="true" />
          <span className="mt-1.5 text-xs font-bold text-[#3A2016]">
            Select Photos or PDF Documents (JPG, PNG, PDF • max 5 MB each)
          </span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,application/pdf"
            capture="environment"
            onChange={(e) => {
              handleSelectFiles(e.target.files);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>

        {/* Selected-but-not-uploaded queue */}
        {pendingFiles.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#B85F38]">
              Selected — Not Yet Uploaded ({pendingFiles.length})
            </p>
            {pendingFiles.map((file, idx) => {
              const key = `${file.name}-${file.size}-${file.lastModified}`;
              const thumb = pendingPreviews[key];
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={file.name}
                        className="h-9 w-9 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <FileText className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#2B1A12]">{file.name}</p>
                      <p className="text-[10px] text-[#8A6A5C]">
                        {(file.size / 1024).toFixed(0)} KB • Ready to upload
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePendingFile(idx)}
                    className="rounded-lg p-1 text-[#A8382A] hover:bg-[#A8382A]/10"
                    aria-label={`Remove ${file.name}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}

            {uploadProgress !== null && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBD4C6]">
                <div
                  className="h-full bg-[#B85F38] transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleUploadAll()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B85F38] py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#3A2016] disabled:opacity-60"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>
                {uploading
                  ? 'Uploading Evidence...'
                  : `Upload ${pendingFiles.length} Selected File(s)`}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* 3. Uploaded Evidence Preview */}
      <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
          Uploaded Evidence Preview ({uploadedEvidence.length})
        </h3>
        {uploadedEvidence.length === 0 ? (
          <p className="mt-2 text-xs text-[#8A6A5C]">
            No evidence uploaded for this visit yet.
          </p>
        ) : (
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {uploadedEvidence.map((ev) => {
              const thumb = uploadedPreviews[ev.id];
              const isPdf = ev.mimeType === 'application/pdf';
              return (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-2.5 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-3 text-xs"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={ev.description}
                        className="h-12 w-12 shrink-0 rounded-lg border border-[#EBD4C6] object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FCF4EE] text-[#B85F38]">
                        {isPdf ? (
                          <FileText className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <FileImage className="h-5 w-5" aria-hidden="true" />
                        )}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#2B1A12]">
                        [{ev.category}] {ev.description}
                      </p>
                      <p className="truncate text-[11px] text-[#8A6A5C]">
                        {ev.originalName} • {(ev.sizeBytes / 1024).toFixed(0)} KB
                      </p>
                      {isPdf && (
                        <button
                          type="button"
                          onClick={() => void handleOpenUploadedPdf(ev)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#B85F38] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          <span>Open PDF</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${ev.originalName}`}
                    onClick={() => void handleRemoveUploaded(ev.id)}
                    className="rounded-lg p-1 text-[#A8382A] hover:bg-[#A8382A]/10"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

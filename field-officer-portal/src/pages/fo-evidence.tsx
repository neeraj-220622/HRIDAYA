import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  FileImage,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { parseApiError } from '../services/api';
import {
  deleteVisitEvidence,
  fetchVisitWorkspace,
  uploadVisitEvidence,
} from '../services/fieldOfficer.service';
import type { EvidenceCategory, EvidenceItem } from '../types/fieldOfficer';

const CATEGORIES: ReadonlyArray<{ value: EvidenceCategory; label: string }> = [
  { value: 'EXTERIOR', label: 'Institution Exterior' },
  { value: 'NAME_BOARD', label: 'Name Board' },
  { value: 'FACILITIES', label: 'Facilities' },
  { value: 'ACCOMMODATION', label: 'Accommodation' },
  { value: 'DINING_KITCHEN', label: 'Dining / Kitchen' },
  { value: 'SANITATION', label: 'Sanitation' },
  { value: 'SAFETY', label: 'Safety Arrangements' },
  { value: 'OTHER', label: 'Other Evidence' },
];

export function OfficerEvidencePage() {
  const { visitId } = useParams<{ visitId: string }>();
  const navigate = useNavigate();

  const [evidenceList, setEvidenceList] = useState<EvidenceItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [category, setCategory] = useState<EvidenceCategory>('EXTERIOR');
  const [description, setDescription] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visitId) return;

    fetchVisitWorkspace(visitId)
      .then((ws) => setEvidenceList(ws.evidence))
      .catch((err) => setError(parseApiError(err, 'Unable to load evidence list.')));
  }, [visitId]);

  useEffect(() => {
    return () => {
      if (previewSrc) URL.revokeObjectURL(previewSrc);
    };
  }, [previewSrc]);

  const handleFileChange = (file: File | null) => {
    setError(null);
    if (previewSrc) {
      URL.revokeObjectURL(previewSrc);
      setPreviewSrc(null);
    }
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setError('Only JPG, PNG, and PDF files are permitted.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Evidence file must not exceed 5 MB.');
      return;
    }
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      setPreviewSrc(URL.createObjectURL(file));
    }
  };

  const handleUpload = async () => {
    setError(null);
    if (!selectedFile) {
      setError('Select or capture an evidence file first.');
      return;
    }
    if (description.trim().length < 3) {
      setError('Please enter a brief evidence description.');
      return;
    }
    if (!visitId) return;

    setUploading(true);
    setProgress(0);
    try {
      const uploaded = await uploadVisitEvidence(
        visitId,
        selectedFile,
        category,
        description.trim(),
        (pct) => setProgress(pct)
      );
      setEvidenceList((prev) => [uploaded, ...prev]);
      setSelectedFile(null);
      setDescription('');
      if (previewSrc) {
        URL.revokeObjectURL(previewSrc);
        setPreviewSrc(null);
      }
    } catch (err) {
      setError(parseApiError(err, 'Evidence upload failed. Please retry.'));
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const handleRemove = async (evidenceId: string) => {
    if (!visitId) return;
    try {
      await deleteVisitEvidence(visitId, evidenceId);
      setEvidenceList((prev) => prev.filter((e) => e.id !== evidenceId));
    } catch (err) {
      setError(parseApiError(err, 'Unable to delete evidence item.'));
    }
  };

  return (
    <OfficerShell
      activeSection="assignments"
      title="Evidence Upload"
      subtitle="Upload private inspection photographs or supporting verification files."
      backTo={`/visits/${visitId}/checklist`}
    >
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#B85F38]/40 bg-[#FCF4EE] p-4 text-xs text-[#5F4336]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
          <span>
            <strong>Privacy Notice:</strong> Avoid photographing children, elderly
            residents, personal identity documents, or sensitive records. Capture only
            facilities, name boards, sanitation, and safety arrangements.
          </span>
        </div>

        <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <h2 className="font-display text-xl text-[#2B1A12]">
            Add Inspection Evidence
          </h2>

          {error && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-3.5 py-2.5 text-xs text-[#A8382A]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#8A6A5C]">
                Evidence Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EvidenceCategory)}
                className="mt-1 h-11 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs font-semibold text-[#2B1A12]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8A6A5C]">
                Description *
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Main entrance name board and gate"
                className="mt-1 h-11 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
              />
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D9C0B0] bg-[#F6E8DF]/60 p-6 text-center hover:border-[#B85F38]">
              <Camera className="h-7 w-7 text-[#B85F38]" aria-hidden="true" />
              <span className="mt-2 text-xs font-bold text-[#3A2016]">
                {selectedFile ? selectedFile.name : 'Tap to capture or select JPG, PNG, PDF (max 5 MB)'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                capture="environment"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>

            {previewSrc && (
              <div className="space-y-2">
                <img
                  src={previewSrc}
                  alt="Selected evidence preview"
                  className="max-h-56 rounded-xl border border-[#EBD4C6] object-contain"
                />
                <button
                  type="button"
                  onClick={() => handleFileChange(null)}
                  className="text-xs font-semibold text-[#A8382A] hover:underline"
                >
                  Remove selected file
                </button>
              </div>
            )}

            {progress !== null && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBD4C6]">
                <div
                  className="h-full bg-[#B85F38] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleUpload()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B85F38] py-3 text-xs font-semibold text-[#FCF4EE] hover:bg-[#3A2016] disabled:opacity-60"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>
                {uploading ? 'Uploading Evidence...' : 'Upload Evidence'}
              </span>
            </button>
          </div>
        </section>

        <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <h2 className="font-display text-lg text-[#2B1A12]">
            Uploaded Evidence ({evidenceList.length})
          </h2>
          <div className="mt-3 space-y-2.5">
            {evidenceList.length === 0 ? (
              <p className="text-xs text-[#8A6A5C]">
                No evidence files uploaded for this visit yet.
              </p>
            ) : (
              evidenceList.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileImage className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#2B1A12]">
                        [{ev.category}] {ev.description}
                      </p>
                      <p className="truncate text-[11px] text-[#8A6A5C]">
                        {ev.originalName} • {(ev.sizeBytes / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove evidence"
                    onClick={() => void handleRemove(ev.id)}
                    className="rounded-lg p-1.5 text-[#A8382A] hover:bg-[#A8382A]/10"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate(`/visits/${visitId}/report-preview`)}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#3A2016] py-3 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
          >
            <span>Next: Preview Inspection Report</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      </div>
    </OfficerShell>
  );
}

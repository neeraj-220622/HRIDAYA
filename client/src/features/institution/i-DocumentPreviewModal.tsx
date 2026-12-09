import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import {
  fetchPrivateDocumentObjectUrl,
  formatDocumentSize,
  parseInstitutionServiceError,
} from './i-institution.service';
import type { UploadedDocumentRecord } from './i-institution.types';

export interface DocumentPreviewModalProps {
  document: UploadedDocumentRecord | null;
  onClose: () => void;
}

export function DocumentPreviewModal({
  document: doc,
  onClose,
}: DocumentPreviewModalProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!doc) {
      return;
    }

    let cancelled = false;
    let activeUrl: string | null = null;
    setIsLoading(true);
    setError(null);
    setObjectUrl(null);

    void fetchPrivateDocumentObjectUrl(doc.contentPath)
      .then((result) => {
        if (cancelled) {
          URL.revokeObjectURL(result.objectUrl);
          return;
        }
        activeUrl = result.objectUrl;
        setObjectUrl(result.objectUrl);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const parsed = parseInstitutionServiceError(
            err,
            'Unable to load private document preview.'
          );
          setError(parsed.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [doc]);

  useEffect(() => {
    if (!doc) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [doc, onClose]);

  if (!doc) {
    return null;
  }

  const isPdf = doc.mimeType === 'application/pdf';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${doc.originalFileName}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1A12]/65 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] shadow-[0_20px_50px_rgba(43,26,18,0.28)]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#EBD4C6] px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate font-display text-lg text-[#2B1A12]">
              {doc.originalFileName}
            </h3>
            <p className="text-xs text-[#8A6A5C]">
              {doc.mimeType} · {formatDocumentSize(doc.sizeBytes)} · Authenticated private preview
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document preview"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex min-h-[340px] flex-1 items-center justify-center overflow-auto bg-[#F6E8DF]/65 p-4">
          {isLoading && (
            <div role="status" className="flex items-center gap-2.5 text-sm text-[#8A6A5C]">
              <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
              <span>Decrypting &amp; loading document preview...</span>
            </div>
          )}

          {error && (
            <div className="flex max-w-md items-start gap-2.5 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 p-4 text-sm text-[#A8382A]">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          {!isLoading && !error && objectUrl && (
            isPdf ? (
              <iframe
                title={doc.originalFileName}
                src={objectUrl}
                className="h-[65vh] w-full rounded-xl border border-[#EBD4C6] bg-white"
              />
            ) : (
              <img
                src={objectUrl}
                alt={doc.originalFileName}
                className="max-h-[65vh] w-auto rounded-xl border border-[#EBD4C6] object-contain shadow-sm"
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}

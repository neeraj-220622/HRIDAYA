import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  formatDocumentSize,
  validateClientDocumentFile,
} from './i-institution.service';
import {
  DOCUMENT_CATEGORY_LABELS,
  type InstitutionDocumentCategory,
  type UploadedDocumentRecord,
} from './i-institution.types';

export interface DocumentUploadFieldProps {
  category: InstitutionDocumentCategory;
  documents: UploadedDocumentRecord[];
  multiple?: boolean;
  disabled?: boolean;
  error?: string;
  onUploadFile: (
    category: InstitutionDocumentCategory,
    file: File,
    replaceDocumentId?: string
  ) => Promise<void>;
  onRemoveDocument: (document: UploadedDocumentRecord) => Promise<void>;
  onPreviewDocument: (document: UploadedDocumentRecord) => void;
}

export function DocumentUploadField({
  category,
  documents,
  multiple = false,
  disabled = false,
  error,
  onUploadFile,
  onRemoveDocument,
  onPreviewDocument,
}: DocumentUploadFieldProps) {
  const meta = DOCUMENT_CATEGORY_LABELS[category];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetRef = useRef<string | undefined>(undefined);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const triggerBrowse = (replaceId?: string) => {
    if (disabled || isUploading) {
      return;
    }
    replaceTargetRef.current = replaceId;
    fileInputRef.current?.click();
  };

  const processSelectedFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) {
      return;
    }

    const files = multiple ? Array.from(fileList) : [fileList[0]];
    setLocalError(null);

    for (const file of files) {
      const validationIssue = validateClientDocumentFile(file);
      if (validationIssue) {
        setLocalError(validationIssue);
        return;
      }
    }

    setIsUploading(true);
    try {
      for (const file of files) {
        await onUploadFile(category, file, replaceTargetRef.current);
        replaceTargetRef.current = undefined;
      }
    } catch (err: unknown) {
      setLocalError(
        err instanceof Error ? err.message : 'Unable to upload verification document.'
      );
    } finally {
      replaceTargetRef.current = undefined;
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void processSelectedFiles(event.target.files);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled || isUploading) {
      return;
    }
    const existingReplaceId = !multiple && documents[0] ? documents[0].id : undefined;
    replaceTargetRef.current = existingReplaceId;
    void processSelectedFiles(event.dataTransfer.files);
  };

  const handleRemove = async (doc: UploadedDocumentRecord) => {
    setLocalError(null);
    setRemovingId(doc.id);
    try {
      await onRemoveDocument(doc);
    } catch (err: unknown) {
      setLocalError(
        err instanceof Error ? err.message : 'Unable to remove verification document.'
      );
    } finally {
      setRemovingId(null);
    }
  };

  const activeError = localError || error;
  const showDropzone = multiple || documents.length === 0;

  return (
    <div className="rounded-[18px] border border-[#EBD4C6] bg-[#FCF4EE] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[#2B1A12]">{meta.title}</h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                meta.required
                  ? 'bg-[#F2D9C9] text-[#B85F38]'
                  : 'border border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]'
              }`}
            >
              {meta.required ? 'Required' : 'Optional'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">{meta.helper}</p>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple={multiple}
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        disabled={disabled || isUploading}
        onChange={handleInputChange}
        className="sr-only"
      />

      {documents.length > 0 && (
        <ul className="mt-3.5 space-y-2.5">
          {documents.map((doc) => {
            const isPdf = doc.mimeType === 'application/pdf';
            const isDeleting = removingId === doc.id;
            return (
              <li
                key={doc.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#B85F38] shadow-xs">
                    {isPdf ? (
                      <FileText className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#2B1A12]">
                      {doc.originalFileName}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#8A6A5C]">
                      <span>{formatDocumentSize(doc.sizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#3A2016]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                        Uploaded
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPreviewDocument(doc)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Preview
                  </button>

                  {!multiple && (
                    <button
                      type="button"
                      disabled={disabled || isUploading || isDeleting}
                      onClick={() => triggerBrowse(doc.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Replace
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={disabled || isUploading || isDeleting}
                    onClick={() => void handleRemove(doc)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#A8382A]/25 bg-[#FCF4EE] px-3 py-1.5 text-xs font-semibold text-[#A8382A] transition-colors hover:bg-[#A8382A]/10 disabled:opacity-50"
                  >
                    {isDeleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {showDropzone && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !isUploading) {
              setIsDragging(true);
            }
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-3.5 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
            isDragging
              ? 'border-[#B85F38] bg-[#F2D9C9]/45'
              : 'border-[#EBD4C6] bg-[#F6E8DF]/45 hover:border-[#E9B68F]'
          }`}
        >
          {isUploading ? (
            <div role="status" className="flex items-center gap-2 text-xs font-semibold text-[#B85F38]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Uploading securely to private verification storage...</span>
            </div>
          ) : (
            <>
              <UploadCloud className="h-6 w-6 text-[#B85F38]" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-[#3A2016]">
                  Drag &amp; drop {multiple ? 'supporting files' : 'your document'} here, or
                </p>
                <p className="text-[11px] text-[#8A6A5C]">
                  Accepted: PDF, JPG, PNG · Max 5 MB per file
                </p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => triggerBrowse()}
                className="mt-1 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-[#B85F38] bg-[#FCF4EE] px-4 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] disabled:opacity-50"
              >
                {multiple ? 'Browse & Add Files' : 'Browse File'}
              </button>
            </>
          )}
        </div>
      )}

      {activeError && (
        <p
          role="alert"
          className="mt-2.5 flex items-start gap-1.5 text-xs font-medium text-[#A8382A]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{activeError}</span>
        </p>
      )}
    </div>
  );
}

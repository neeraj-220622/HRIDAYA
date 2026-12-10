import { useId, useRef, useState, type ChangeEvent } from 'react';
import { FileText, RefreshCw, Trash2, Upload } from 'lucide-react';
import type { SelectedDocumentMeta } from '../types/r-onboarding-types';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface DocumentUploadProps {
  label: string;
  helperText: string;
  value: SelectedDocumentMeta | null;
  error?: string;
  onChange: (next: SelectedDocumentMeta | null) => void;
}

export function RestaurantDocumentUpload({
  label,
  helperText,
  value,
  error,
  onChange,
}: DocumentUploadProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | undefined>();

  const displayedError = localError || error;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const lowerName = file.name.toLowerCase();
    const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasAllowedMime = !file.type || ALLOWED_MIME_TYPES.has(file.type.toLowerCase());

    if (!hasAllowedExt || !hasAllowedMime) {
      setLocalError('Please choose a PDF, JPG, or PNG file.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setLocalError('File size must be 5 MB or less.');
      event.target.value = '';
      return;
    }

    setLocalError(undefined);
    onChange({
      fileName: file.name,
      fileSizeBytes: file.size,
      fileType: file.type || 'Document',
      file,
    });
    event.target.value = '';
  };

  const handleRemove = () => {
    setLocalError(undefined);
    onChange(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
      >
        {label}
      </label>

      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        onChange={handleFileChange}
        className="sr-only"
      />

      {value ? (
        <div className="flex flex-col gap-3 rounded-[16px] border border-[#EBD4C6] bg-[#F6E8DF] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#B85F38]">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#2B1A12]">
                {value.fileName}
              </p>
              <p className="text-[11px] text-[#8A6A5C]">
                {formatFileSize(value.fileSizeBytes)} • Selected in browser (pending backend upload)
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#B85F38] bg-[#FCF4EE] px-3 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Replace</span>
            </button>
            <button
              type="button"
              onClick={handleRemove}
              aria-label={`Remove ${value.fileName}`}
              className="inline-flex items-center gap-1 rounded-full border border-[#A8382A]/35 bg-[#FCF4EE] px-3 py-1.5 text-xs font-semibold text-[#A8382A] transition-colors hover:bg-[#A8382A]/10"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[16px] border border-dashed px-4 py-5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
            displayedError
              ? 'border-[#A8382A] bg-[#A8382A]/5'
              : 'border-[#B85F38]/55 bg-[#FCF4EE] hover:bg-[#F6E8DF]'
          }`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2D9C9] text-[#3A2016]">
            <Upload className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-[#2B1A12]">
            Choose file to upload
          </span>
          <span className="text-xs text-[#8A6A5C]">{helperText}</span>
        </button>
      )}

      {displayedError && (
        <p role="alert" className="text-xs font-medium text-[#A8382A]">
          {displayedError}
        </p>
      )}
    </div>
  );
}

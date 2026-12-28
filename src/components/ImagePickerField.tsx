import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CheckCircle2, Link2, Loader2, Upload } from 'lucide-react';
import { AGRID_PHOTO_OPTIONS } from '../data/seedData';
import { formatFileSizeFr } from '../utils/imageUpload';
import { compressAndUploadImage, isMediaRef } from '../utils/mediaStore';
import { ArtisanImage } from './ArtisanImage';

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  maxWidth?: number;
  showGallery?: boolean;
  previewAspectClass?: string;
  onUploadingChange?: (uploading: boolean) => void;
}

export function ImagePickerField({
  label,
  value,
  onChange,
  maxWidth = 1280,
  showGallery = true,
  previewAspectClass = 'aspect-[4/3]',
  onUploadingChange,
}: ImagePickerFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSummary, setUploadSummary] = useState('');

  const isDataUrl = value.startsWith('data:');
  const isStoredMedia = isMediaRef(value);
  const isExternalUrl = /^https?:\/\//i.test(value);

  const processFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    setUploadSummary('');
    setUploading(true);
    onUploadingChange?.(true);
    try {
      const uploaded = await compressAndUploadImage(file, maxWidth);
      onChange(uploaded.ref);
      setUploadSummary(
        `Photo prête (${formatFileSizeFr(uploaded.originalBytes)} → ${formatFileSizeFr(uploaded.sizeBytes)})`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Impossible d’importer cette image.'
      );
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  };

  const handleFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void processFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void processFile(file);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#141916]">{label}</span>
        <button
          type="button"
          onClick={() => setShowUrlInput((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#525C55] hover:text-[#1F4A3A] cursor-pointer"
        >
          <Link2 className="h-3 w-3" aria-hidden="true" />
          <span>
            {showUrlInput
              ? 'Masquer le champ de lien'
              : 'Utiliser un lien web (optionnel)'}
          </span>
        </button>
      </div>

      {uploadError ? (
        <p
          role="alert"
          className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {uploadError}
        </p>
      ) : null}

      {uploadSummary ? (
        <p className="inline-flex items-center gap-1.5 rounded border border-[#C8D8D0] bg-[#EBF1EE] px-3 py-1.5 text-xs text-[#1F4A3A]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{uploadSummary}</span>
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-12 sm:items-start">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => {
            if (!uploading) fileInputRef.current?.click();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          aria-label={`Changer ${label}`}
          className={`group relative overflow-hidden rounded-md border-2 bg-[#EFF2F0] transition-colors cursor-pointer sm:col-span-4 ${previewAspectClass} ${
            isDragging
              ? 'border-[#1F4A3A] ring-2 ring-[#1F4A3A]/20'
              : 'border-[#E2E5E2] hover:border-[#1F4A3A]/60'
          }`}
        >
          <ArtisanImage
            src={value}
            alt={label}
            title={label}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#141916]">
              <Upload className="h-3 w-3" aria-hidden="true" />
              <span>Changer</span>
            </span>
          </div>
        </div>

        <div className="space-y-3 sm:col-span-8">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-md border border-dashed p-3 transition-colors ${
              isDragging
                ? 'border-[#1F4A3A] bg-[#EBF1EE]'
                : 'border-[#C8D8D0] bg-[#F8F9F8]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelected}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#1F4A3A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#16362A] disabled:opacity-60 cursor-pointer"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {uploading
                    ? 'Optimisation en cours...'
                    : 'Choisir ou prendre une photo'}
                </span>
              </button>
              <span className="text-[11px] text-[#525C55]">
                Ou déposez une image ici (JPG, PNG, WebP — toute taille)
              </span>
            </div>
          </div>

          {showUrlInput || (isExternalUrl && !isStoredMedia) ? (
            <input
              type="text"
              value={isDataUrl || isStoredMedia ? '' : value}
              onChange={(e) => {
                setUploadSummary('');
                setUploadError('');
                onChange(e.target.value);
              }}
              placeholder="Coller un lien d’image (https://...)"
              className="min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-xs text-[#141916] placeholder:text-[#6E7871] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
            />
          ) : null}

          {showGallery ? (
            <div>
              <p className="mb-1.5 text-[11px] text-[#6E7871]">
                Ou choisissez en un clic dans la galerie AGRI-D :
              </p>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {AGRID_PHOTO_OPTIONS.map((opt) => {
                  const selected = value === opt.url;
                  return (
                    <button
                      key={opt.url}
                      type="button"
                      onClick={() => {
                        setUploadSummary('');
                        setUploadError('');
                        onChange(opt.url);
                      }}
                      className={`overflow-hidden rounded border-2 transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#1F4A3A]'
                          : 'border-transparent hover:border-[#B9C0BC]'
                      }`}
                      title={opt.label}
                    >
                      <ArtisanImage
                        src={opt.url}
                        alt={opt.label}
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

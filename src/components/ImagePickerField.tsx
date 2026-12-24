import { useRef, useState, type ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
import { AGRID_PHOTO_OPTIONS } from '../data/seedData';
import { compressImageFile } from '../utils/imageUpload';
import { ArtisanImage } from './ArtisanImage';

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  maxWidth?: number;
  showGallery?: boolean;
  previewAspectClass?: string;
}

export function ImagePickerField({
  label,
  value,
  onChange,
  maxWidth = 960,
  showGallery = true,
  previewAspectClass = 'aspect-[4/3]',
}: ImagePickerFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setIsProcessing(true);
    try {
      const compressedDataUrl = await compressImageFile(file, maxWidth, 0.78);
      onChange(compressedDataUrl);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Erreur lors du chargement de l’image.'
      );
    } finally {
      setIsProcessing(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#141916]">{label}</span>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#1F4A3A]/35 bg-[#EBF1EE] px-3 py-1.5 text-xs font-medium text-[#1F4A3A] hover:border-[#1F4A3A] disabled:opacity-60 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isProcessing ? 'Chargement...' : 'Importer une photo'}</span>
          </button>
        </div>
      </div>

      {uploadError ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-800">
          {uploadError}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-12 sm:items-start">
        <div
          className={`overflow-hidden rounded-md border border-[#E2E5E2] bg-[#EFF2F0] sm:col-span-4 ${previewAspectClass}`}
        >
          <ArtisanImage
            src={value}
            alt={label}
            title={label}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="space-y-2.5 sm:col-span-8">
          <input
            type="text"
            value={value.startsWith('data:image/') ? '' : value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              value.startsWith('data:image/')
                ? 'Photo importée depuis votre appareil (collez une URL pour remplacer)'
                : 'Coller une URL d’image (https://...)'
            }
            className="min-h-[38px] w-full rounded-md border border-[#E2E5E2] bg-white px-3 py-1.5 text-xs text-[#141916] placeholder:text-[#6E7871] focus:border-[#1F4A3A] focus:outline-none focus:ring-1 focus:ring-[#1F4A3A]"
          />

          {showGallery ? (
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {AGRID_PHOTO_OPTIONS.map((opt) => {
                const selected = value === opt.url;
                return (
                  <button
                    key={opt.url}
                    type="button"
                    onClick={() => onChange(opt.url)}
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
          ) : null}
        </div>
      </div>
    </div>
  );
}

export interface CompressedImageResult {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp';
  sizeBytes: number;
  originalBytes: number;
  width: number;
  height: number;
}

export const MAX_MEDIA_DATA_URL_CHARS = 420_000;

/**
 * Formats byte count cleanly in French (Ko / Mo).
 */
export function formatFileSizeFr(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

/**
 * Compresses any image file selected by the user (even large 5–15 MB smartphone
 * photos) into a crisp, compact JPEG/WebP data URL strictly under the target
 * ceiling so uploads always succeed quickly and persist reliably.
 */
export function compressImageFile(
  file: File,
  maxWidth = 1280,
  targetMaxChars = 320_000
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Veuillez sélectionner un fichier image valide (JPG, PNG, WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'));
    reader.onload = () => {
      const rawResult = typeof reader.result === 'string' ? reader.result : '';
      if (!rawResult) {
        reject(new Error('Le fichier image est vide.'));
        return;
      }

      const img = new Image();
      img.onerror = () =>
        reject(
          new Error(
            'Ce format d’image n’est pas pris en charge par le navigateur (essayez JPG, PNG ou WebP).'
          )
        );
      img.onload = () => {
        const safeTarget = Math.min(targetMaxChars, MAX_MEDIA_DATA_URL_CHARS);
        let currentMaxWidth = Math.max(320, maxWidth);
        let chosenDataUrl = '';
        let chosenMime: 'image/jpeg' | 'image/webp' = 'image/jpeg';
        let finalWidth = img.width;
        let finalHeight = img.height;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Impossible de compresser l’image dans ce navigateur.'));
          return;
        }

        // Iteratively try WebP (better ratio) then JPEG across qualities & widths
        const qualitySteps = [0.82, 0.72, 0.62, 0.52, 0.42];
        const widthSteps = [
          currentMaxWidth,
          Math.min(currentMaxWidth, 1024),
          Math.min(currentMaxWidth, 840),
          Math.min(currentMaxWidth, 680),
          520,
        ].filter((w, i, arr) => i === 0 || w < arr[i - 1]);

        outer: for (const w of widthSteps) {
          const scale = img.width > w ? w / img.width : 1;
          finalWidth = Math.max(1, Math.round(img.width * scale));
          finalHeight = Math.max(1, Math.round(img.height * scale));
          canvas.width = finalWidth;
          canvas.height = finalHeight;
          // Fill white background so transparent PNGs convert cleanly to JPEG/WebP
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, finalWidth, finalHeight);
          ctx.drawImage(img, 0, 0, finalWidth, finalHeight);

          for (const mime of ['image/webp', 'image/jpeg'] as const) {
            for (const q of qualitySteps) {
              try {
                const candidate = canvas.toDataURL(mime, q);
                if (!candidate.startsWith(`data:${mime};base64,`)) continue;
                chosenDataUrl = candidate;
                chosenMime = mime;
                if (candidate.length <= safeTarget) {
                  break outer;
                }
              } catch {
                // Skip unsupported mime type
              }
            }
          }
          currentMaxWidth = w;
        }

        if (!chosenDataUrl) {
          reject(new Error('Impossible de compresser cette image.'));
          return;
        }

        if (chosenDataUrl.length > MAX_MEDIA_DATA_URL_CHARS) {
          reject(
            new Error(
              'Cette image reste trop lourde après compression automatique. Essayez une photo plus simple ou recadrée.'
            )
          );
          return;
        }

        resolve({
          dataUrl: chosenDataUrl,
          mimeType: chosenMime,
          sizeBytes: chosenDataUrl.length,
          originalBytes: file.size || chosenDataUrl.length,
          width: finalWidth,
          height: finalHeight,
        });
      };
      img.src = rawResult;
    };

    reader.readAsDataURL(file);
  });
}

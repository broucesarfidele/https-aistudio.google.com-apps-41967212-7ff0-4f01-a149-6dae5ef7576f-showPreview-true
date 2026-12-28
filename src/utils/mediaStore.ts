import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, OperationType, handleFirestoreError } from '../firebase';
import {
  compressImageFile,
  type CompressedImageResult,
} from './imageUpload';

export const MEDIA_REF_PREFIX = 'media:';

const mediaCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string | null>>();

export function isMediaRef(value: string | undefined | null): boolean {
  return typeof value === 'string' && value.startsWith(MEDIA_REF_PREFIX);
}

export function extractMediaId(ref: string): string {
  return ref.slice(MEDIA_REF_PREFIX.length).trim();
}

export function getCachedMediaUrl(ref: string): string | undefined {
  return mediaCache.get(ref);
}

export function resolveMediaUrl(ref: string): Promise<string | null> {
  if (!isMediaRef(ref)) return Promise.resolve(ref || null);
  const cached = mediaCache.get(ref);
  if (cached) return Promise.resolve(cached);

  const pending = inflightRequests.get(ref);
  if (pending) return pending;

  const mediaId = extractMediaId(ref);
  if (!mediaId || !/^[a-zA-Z0-9_-]{1,128}$/.test(mediaId)) {
    return Promise.resolve(null);
  }

  const promise = getDoc(doc(db, 'media', mediaId))
    .then((snap) => {
      if (!snap.exists()) return null;
      const dataUrl = snap.data()?.dataUrl;
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        mediaCache.set(ref, dataUrl);
        return dataUrl;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequests.delete(ref);
    });

  inflightRequests.set(ref, promise);
  return promise;
}

function makeMediaId(): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-6);
  return `med_${random}`;
}

export interface UploadedMediaResult extends CompressedImageResult {
  ref: string;
  mediaId: string;
}

export async function compressAndUploadImage(
  file: File,
  maxWidth = 1280
): Promise<UploadedMediaResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Connectez-vous pour importer une image.');
  }
  const compressed = await compressImageFile(file, maxWidth);
  const mediaId = makeMediaId();
  const ref = `${MEDIA_REF_PREFIX}${mediaId}`;

  try {
    await setDoc(doc(db, 'media', mediaId), {
      id: mediaId,
      dataUrl: compressed.dataUrl,
      mimeType: compressed.mimeType,
      sizeBytes: compressed.sizeBytes,
      ownerUserId: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `media/${mediaId}`);
  }

  mediaCache.set(ref, compressed.dataUrl);
  return {
    ...compressed,
    ref,
    mediaId,
  };
}

/**
 * Ensures any image URL passed to save functions is persistable without blocking:
 * if it is a raw data:image/... URL, it is automatically compressed and stored
 * in /media/{mediaId} and replaced with its lightweight 'media:<id>' reference.
 */
export async function ensureStoredImageUrl(
  url: string,
  maxWidth = 1000
): Promise<string> {
  const trimmed = (url || '').trim();
  if (!trimmed || !trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  const resp = await fetch(trimmed);
  const blob = await resp.blob();
  const mime = blob.type || 'image/jpeg';
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  const file = new File([blob], `photo.${ext}`, { type: mime });
  const uploaded = await compressAndUploadImage(file, maxWidth);
  return uploaded.ref;
}

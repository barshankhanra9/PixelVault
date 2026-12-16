import { loadPdfJs } from './pdfLoader';

export interface RecentFileEntry {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  toolLabel?: string;
  blob: Blob;
  thumbnailBlob: Blob | null;
}

const DB_NAME = 'pixelvault_recent_db';
const DB_VERSION = 1;
const STORE_NAME = 'recent_files';
export const MAX_RECENT_FILES = 10;
export const RECENT_VAULT_EVENT = 'pixelvault-recent-updated';

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
}

function notifyVaultChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RECENT_VAULT_EVENT));
  }
}

async function generateThumbnailBlob(blob: Blob, filename: string): Promise<Blob | null> {
  const lower = filename.toLowerCase();
  const isImage =
    blob.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|svg)$/i.test(lower);

  if (isImage) {
    try {
      const maxThumb = 240;
      if (typeof createImageBitmap === 'function' && blob.type !== 'image/svg+xml') {
        const bmp = await createImageBitmap(blob);
        try {
          const ratio = Math.min(1, maxThumb / Math.max(bmp.width, bmp.height));
          const w = Math.max(1, Math.round(bmp.width * ratio));
          const h = Math.max(1, Math.round(bmp.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(bmp, 0, 0, w, h);
          return await new Promise<Blob | null>((res) =>
            canvas.toBlob((b) => res(b), 'image/jpeg', 0.8)
          );
        } finally {
          bmp.close();
        }
      }

      // Fallback via HTMLImageElement (handles SVG & older browsers)
      return await new Promise<Blob | null>((resolve) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          const iw = img.naturalWidth || 240;
          const ih = img.naturalHeight || 240;
          const ratio = Math.min(1, maxThumb / Math.max(iw, ih));
          const w = Math.max(1, Math.round(iw * ratio));
          const h = Math.max(1, Math.round(ih * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.8);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(null);
        };
        img.src = url;
      });
    } catch {
      return null;
    }
  }

  const isPdf = blob.type === 'application/pdf' || lower.endsWith('.pdf');
  if (isPdf && blob.size <= 12 * 1024 * 1024) {
    try {
      const pdfjs = await loadPdfJs();
      const buf = await blob.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) });
      const doc = await loadingTask.promise;
      try {
        const page = await doc.getPage(1);
        const vp = page.getViewport({ scale: 1 });
        const scale = Math.min(1, 220 / Math.max(vp.width, vp.height));
        const scaledVp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(scaledVp.width));
        canvas.height = Math.max(1, Math.round(scaledVp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: scaledVp, canvas }).promise;
        return await new Promise<Blob | null>((res) =>
          canvas.toBlob((b) => res(b), 'image/jpeg', 0.8)
        );
      } finally {
        await doc.cleanup();
        await loadingTask.destroy();
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function getRecentFiles(): Promise<RecentFileEntry[]> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as RecentFileEntry[]) || [];
        items.sort((a, b) => b.createdAt - a.createdAt);
        resolve(items.slice(0, MAX_RECENT_FILES));
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveRecentFile(
  blob: Blob,
  filename: string,
  toolLabel?: string
): Promise<void> {
  if (!blob || blob.size <= 0 || typeof indexedDB === 'undefined') return;

  try {
    const existing = await getRecentFiles();
    const now = Date.now();

    // Deduplicate if the same filename & byte size was saved very recently (e.g. Generate + Download)
    const duplicate = existing.find(
      (item) =>
        item.filename === filename &&
        item.sizeBytes === blob.size &&
        now - item.createdAt < 60_000
    );
    if (duplicate) return;

    const thumbnailBlob = await generateThumbnailBlob(blob, filename);
    const entry: RecentFileEntry = {
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      filename,
      mimeType: blob.type || 'application/octet-stream',
      sizeBytes: blob.size,
      createdAt: now,
      toolLabel,
      blob,
      thumbnailBlob,
    };

    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(entry);

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = (getAllReq.result as RecentFileEntry[]) || [];
        all.sort((a, b) => b.createdAt - a.createdAt);
        const overflow = all.slice(MAX_RECENT_FILES);
        for (const oldItem of overflow) {
          store.delete(oldItem.id);
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });

    notifyVaultChanged();
  } catch {
    // Ignore IndexedDB quota or private browsing errors gracefully
  }
}

export async function deleteRecentFile(id: string): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
    notifyVaultChanged();
  } catch {
    // ignore
  }
}

export async function clearAllRecentFiles(): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
    notifyVaultChanged();
  } catch {
    // ignore
  }
}

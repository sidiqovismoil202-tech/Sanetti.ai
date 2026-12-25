export interface CompressedImageResult {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  sizeBytes: number;
  originalSizeBytes: number;
  width: number;
  height: number;
}

const MAX_DATA_URL_BYTES = 340_000; // comfortably under Firestore 450_000 char rule cap

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error("Rasmni o'qib bo'lmadi."));
      }
    };
    reader.onerror = () => reject(new Error("Rasm faylini o'qishda xatolik."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Rasmni ochib bo\'lmadi. Boshqa fayl tanlang.'));
    img.src = src;
  });
}

export async function compressImageFile(
  file: File,
  options: { maxDimension?: number; initialQuality?: number } = {},
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Faqat rasm faylini (JPG, PNG, WebP) tanlang.');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Rasm hajmi 20 MB dan kichik bo\'lishi kerak.');
  }

  const maxDimension = options.maxDimension ?? 1000;
  let quality = options.initialQuality ?? 0.8;

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  const scale = Math.min(1, maxDimension / Math.max(width, height));
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Brauzer rasmni siqishni qo\'llab-quvvatlamaydi.');
  }

  const renderAt = (w: number, h: number, q: number): string => {
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', q);
  };

  let curW = width;
  let curH = height;
  let dataUrl = renderAt(curW, curH, quality);

  // Iteratively reduce quality and dimensions until safely inside free-tier Firestore limit
  let attempts = 0;
  while (dataUrl.length > MAX_DATA_URL_BYTES && attempts < 8) {
    attempts += 1;
    if (quality > 0.45) {
      quality = Math.max(0.4, quality - 0.12);
    } else {
      curW = Math.max(320, Math.round(curW * 0.8));
      curH = Math.max(320, Math.round(curH * 0.8));
    }
    dataUrl = renderAt(curW, curH, quality);
  }

  if (dataUrl.length > 440_000) {
    throw new Error("Rasmni kerakli hajmgacha siqib bo'lmadi. Kichikroq rasm yuklang.");
  }

  return {
    dataUrl,
    mimeType: 'image/jpeg',
    sizeBytes: dataUrl.length,
    originalSizeBytes: file.size,
    width: curW,
    height: curH,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

import type { MenuData } from '../types';
import { isMenuData, normalizeMenuData } from '../utils/normalizeMenuData';
import { parseMenuText } from '../utils/parseMenuText';

export type ScanProgress = {
  stage: 'api' | 'ocr';
  message: string;
};

async function scanMenuViaApi(
  imageBase64: string,
  mimeType: string,
): Promise<{ menu?: MenuData; unavailable: boolean; error?: string }> {
  try {
    const response = await fetch(new URL('api/scan-menu', window.location.href), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType }),
    });

    const raw = await response.text();
    let data: { error?: string } & Partial<MenuData> = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      return { unavailable: true };
    }

    if (!response.ok) {
      return {
        unavailable: response.status === 404,
        error: data.error || '菜單辨識失敗，請重新拍攝清晰的菜單照片。',
      };
    }

    if (!isMenuData(data)) {
      return { unavailable: false, error: '照片中未偵測到有效的飲料品項，請拉近拍攝菜單文字後再試。' };
    }

    return { unavailable: false, menu: normalizeMenuData(data) };
  } catch (err) {
    if (err instanceof TypeError) {
      return { unavailable: true };
    }
    throw err;
  }
}

async function preprocessForOcr(imageSource: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('無法讀取菜單照片，請重新拍攝。'));
    img.onload = () => {
      const scale = img.width < 1200 ? 1200 / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageSource);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = image.data;
      for (let i = 0; i < pixels.length; i += 4) {
        const gray = pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
        const contrasted = gray < 150 ? Math.max(0, gray - 25) : Math.min(255, gray + 20);
        pixels[i] = contrasted;
        pixels[i + 1] = contrasted;
        pixels[i + 2] = contrasted;
      }
      ctx.putImageData(image, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.src = imageSource;
  });
}

async function scanMenuViaOcr(
  previewUrl: string,
  onProgress?: (progress: ScanProgress) => void,
): Promise<MenuData> {
  onProgress?.({ stage: 'ocr', message: '正在載入本機文字辨識，首次掃描需要下載中文字庫...' });
  const tesseract = await import('tesseract.js');
  const createWorker = tesseract.createWorker;
  const worker = await createWorker(['chi_tra', 'eng'], 1, {
    logger: (entry) => {
      if (entry.status === 'recognizing text' && typeof entry.progress === 'number') {
        const pct = Math.round(entry.progress * 100);
        onProgress?.({ stage: 'ocr', message: `正在辨識菜單文字與價格... ${pct}%` });
      }
    },
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: tesseract.PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
    });
    const prepared = await preprocessForOcr(previewUrl);
    const result = await worker.recognize(prepared);
    const menu = parseMenuText(result.data.text || '');
    if (menu.items.length === 0) {
      throw new Error('照片中未偵測到有效的飲料品項，請拉近拍攝菜單文字後再試。');
    }
    return menu;
  } finally {
    await worker.terminate();
  }
}

export async function scanMenuImage(options: {
  imageBase64: string;
  mimeType: string;
  previewUrl: string;
  onProgress?: (progress: ScanProgress) => void;
}): Promise<MenuData> {
  options.onProgress?.({ stage: 'api', message: '正在連線菜單辨識服務...' });
  const api = await scanMenuViaApi(options.imageBase64, options.mimeType);
  if (api.menu) return api.menu;

  try {
    return await scanMenuViaOcr(options.previewUrl, options.onProgress);
  } catch (ocrError) {
    if (api.error && !api.unavailable) {
      throw new Error(api.error);
    }
    throw ocrError instanceof Error
      ? ocrError
      : new Error('無法解析菜單，請稍後再試。');
  }
}

import type { MenuData } from '../types';
import { isMenuData, normalizeMenuData } from '../utils/normalizeMenuData';
import { parseMenuText } from '../utils/parseMenuText';

export type ScanProgress = {
  stage: 'api' | 'ai' | 'ocr';
  message: string;
};

const MENU_SCAN_PROMPT =
  '你是專精台灣手搖飲料菜單辨識的助手。請完整讀取這張菜單圖片，提取店家名稱、電話、分類、所有飲料品項、杯型與價格，以及加料。所有文字一律使用繁體中文，價格必須是新台幣整數。不要遺漏菜單上的品項，也不要捏造不存在的飲料或杯型。請看分類標題或品項旁的 M、L、中杯、大杯標示：若該分類或品項只有大杯，sizes 填 ["L"]，priceL 填菜單價格，priceM 填相同價格；若只有中杯，sizes 填 ["M"]，priceM 填菜單價格，priceL 填相同價格；若同時有中杯與大杯，sizes 填 ["M","L"]。像 50:65、50/65 這種兩個價格，前者是中杯、後者是大杯。若分類標了 M 與 L 但只印一個價格，兩個杯型都提供且同價。若菜單完全沒有杯型標示且只有一個價格，sizes 填 ["M","L"]，兩個價格都填該價格。若菜單沒有加料，toppings 回傳空陣列。sugarOptions 填菜單印出的甜度原文，例如全糖、七分、五分、三分、無糖，不要改寫成正常糖或半糖。iceOptions 填菜單印出的冰量原文，例如正常、少冰、微冰、去冰。菜單沒寫甜度或冰量時，該陣列留空。品項標示可做熱飲時 allowHot 為 true，標示限冰飲或只能做冰的為 false。';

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

async function scanMenuViaFirebaseAi(
  imageBase64: string,
  mimeType: string,
  onProgress?: (progress: ScanProgress) => void,
): Promise<MenuData> {
  onProgress?.({ stage: 'ai', message: '正在用 AI 辨識菜單品項與價格...' });
  const { getAI, getGenerativeModel, GoogleAIBackend, Schema } = await import('firebase/ai');
  const { app } = await import('../firebase');
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const model = getGenerativeModel(ai, {
    model: 'gemini-3.5-flash-lite',
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: Schema.object({
        properties: {
          shopName: Schema.string(),
          shopPhone: Schema.string(),
          categories: Schema.array({ items: Schema.string() }),
          items: Schema.array({
            items: Schema.object({
              properties: {
                name: Schema.string(),
                category: Schema.string(),
                priceM: Schema.integer(),
                priceL: Schema.integer(),
                sizes: Schema.array({ items: Schema.string() }),
                description: Schema.string(),
                allowHot: Schema.boolean(),
                popular: Schema.boolean(),
              },
              optionalProperties: ['description', 'allowHot', 'popular', 'priceL', 'sizes'],
            }),
          }),
          toppings: Schema.array({
            items: Schema.object({
              properties: {
                name: Schema.string(),
                price: Schema.integer(),
              },
            }),
          }),
          sugarOptions: Schema.array({ items: Schema.string() }),
          iceOptions: Schema.array({ items: Schema.string() }),
        },
        optionalProperties: ['shopPhone', 'categories', 'toppings', 'sugarOptions', 'iceOptions'],
      }),
    },
  });

  const result = await model.generateContent([
    { type: 'inlineData', inlineData: { data: imageBase64, mimeType } },
    MENU_SCAN_PROMPT,
  ]);
  const rawText = result.response.text()?.trim();
  if (!rawText) {
    throw new Error('AI 沒有讀到菜單內容，請重新拍攝清晰的菜單照片。');
  }

  const parsed = JSON.parse(rawText) as Partial<MenuData>;
  const menu = normalizeMenuData(parsed);
  if (menu.items.length === 0) {
    throw new Error('照片中未偵測到有效的飲料品項，請拉近拍攝菜單文字後再試。');
  }
  return menu;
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
    const original = await worker.recognize(previewUrl);
    let menu = parseMenuText(original.data.text || '');
    if (menu.items.length === 0) {
      const prepared = await preprocessForOcr(previewUrl);
      const enhanced = await worker.recognize(prepared);
      menu = parseMenuText(enhanced.data.text || '');
    }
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
    return await scanMenuViaFirebaseAi(options.imageBase64, options.mimeType, options.onProgress);
  } catch (aiError) {
    console.warn('Firebase AI menu scan failed, falling back to OCR.', aiError);
  }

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

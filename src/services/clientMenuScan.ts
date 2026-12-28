import type { MenuData } from '../types';
import { isMenuData, normalizeMenuData } from '../utils/normalizeMenuData';
import { parseMenuText } from '../utils/parseMenuText';

export type ScanProgress = {
  stage: 'api' | 'ai' | 'ocr';
  message: string;
};

const MENU_SCAN_PROMPT =
  '你是辨識台灣菜單的助手。菜單可能是手搖飲料，也可能是便當或一般餐廳。請完整讀取這張菜單圖片，提取店家名稱、電話、分類、所有品項與價格，以及加料或加點。所有文字一律使用繁體中文，價格必須是新台幣整數。不要遺漏菜單上的品項，也不要捏造不存在的品項、杯型、甜度或冰量。menuKind：有中杯、大杯、M、L、甜度或冰量，或明顯是飲料店時填 drink；便當、燴飯、套餐、簡餐或一般餐廳菜色填 meal。飲料品項看杯型標示：只有大杯時 sizes 填 ["L"]，priceL 填菜單價格，priceM 填相同價格；只有中杯時 sizes 填 ["M"]；同時有中杯與大杯時 sizes 填 ["M","L"]。像 50:65、50/65 這種兩個價格，前者是中杯、後者是大杯。飲料菜單完全沒有杯型標示且只有一個價格時，sizes 填 ["M","L"]，兩個價格都填該價格。餐點品項不要填 sizes，priceM 與 priceL 都填該品項價格，allowHot 填 false。便當店若另賣紅茶、奶茶、咖啡，那些品項仍依飲料規則填杯型，不要把整張菜單都當成飲料。若菜單沒有加料或加點，toppings 回傳空陣列，不要自行補常見加料。sugarOptions 與 iceOptions 只填菜單印出的原文；沒寫就留空。飲料標示可做熱飲時 allowHot 為 true，限冰飲為 false。' +
  '分類標題（例如：燉飯、義大利麵、日系洋食、主餐、套餐、飲料、甜點等）不要當成品項。' +
  '只有明確標有價格、或明顯是可點選的菜名／飲品名稱，才建立為 items。' +
  '若一行同時出現分類名稱與多個菜名（例如「日系洋食 燉飯、義大利麵」），分類名稱只放入 categories，菜名才拆成獨立品項並共用該價格。' +
  '不要把分類標題本身做成菜單品項。' +
  '若同一行或相近位置出現多個品項名稱（以頓號、逗號、斜線或空格分隔），請將它們拆成獨立的品項，不要合併成一個。';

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
      return { unavailable: false, error: '照片中未偵測到有效的品項，請拉近拍攝菜單文字後再試。' };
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
          menuKind: Schema.string(),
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
        optionalProperties: ['shopPhone', 'menuKind', 'categories', 'toppings', 'sugarOptions', 'iceOptions'],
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
    throw new Error('照片中未偵測到有效的品項，請拉近拍攝菜單文字後再試。');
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
      throw new Error('照片中未偵測到有效的品項，請拉近拍攝菜單文字後再試。');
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

import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { normalizeMenuData } from './src/utils/normalizeMenuData';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '12mb' }));

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('尚未設定 GEMINI_API_KEY，請於 AI Studio 的 Settings > Secrets 面板確認金鑰。');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const menuSchema = {
  type: 'object',
  properties: {
    shopName: {
      type: 'string',
      description: '飲料店名稱（繁體中文），若菜單上沒寫請依品項風格合理命名如「手搖茶飲菜單」',
    },
    shopPhone: {
      type: 'string',
      description: '菜單上的店家電話（若無則留空字串）',
    },
    categories: {
      type: 'array',
      items: { type: 'string' },
      description: '飲品分類列表，例如：原茶系列、鮮奶拿鐵、果茶特調、口感嚼嚼',
    },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '飲品名稱（繁體中文）' },
          category: { type: 'string', description: '所屬分類，需對應 categories 其中一項' },
          priceM: { type: 'number', description: '中杯 (M) 價格（新台幣整數，若只有大杯請與 priceL 相同）' },
          priceL: { type: 'number', description: '大杯 (L) 價格（新台幣整數，若只有中杯請與 priceM 相同）' },
          sizes: {
            type: 'array',
            items: { type: 'string', description: '可選杯型，只能是 M 或 L' },
            description: '此品項實際提供的杯型。只有大杯填 ["L"]，只有中杯填 ["M"]，兩者都有填 ["M","L"]',
          },
          description: { type: 'string', description: '簡短特色說明或基底茶種（15字內，無則留空）' },
          allowHot: { type: 'boolean', description: '是否可做熱飲（純冰沙、氣泡飲、冰鮮果類通常為 false）' },
          popular: { type: 'boolean', description: '是否為菜單標示推薦、招牌或星號品項' },
        },
        required: ['name', 'category', 'priceM', 'priceL', 'sizes', 'description', 'allowHot', 'popular'],
      },
      description: '從菜單辨識出的所有飲料品項（最多 80 項）',
    },
    toppings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '加料名稱，例如：珍珠、椰果、粉粿、芝士奶蓋' },
          price: { type: 'number', description: '加料價格（新台幣整數）' },
        },
        required: ['name', 'price'],
      },
      description: '從菜單辨識出的加料清單；若菜單未列出加料，請回傳常見台式手搖加料預設清單',
    },
    sugarOptions: {
      type: 'array',
      items: { type: 'string' },
      description: '菜單印出的甜度原文，例如全糖、七分、五分、三分、無糖。沒寫則空陣列',
    },
    iceOptions: {
      type: 'array',
      items: { type: 'string' },
      description: '菜單印出的冰量原文，例如正常、少冰、微冰、去冰。沒寫則空陣列',
    },
  },
  required: ['shopName', 'shopPhone', 'categories', 'items', 'toppings'],
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/scan-menu', async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body as {
      imageBase64?: string;
      mimeType?: string;
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: '請先拍攝或上傳清晰的飲料菜單照片。' });
      return;
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    const safeMime = mimeType && allowedMimes.includes(mimeType) ? mimeType : 'image/jpeg';
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');

    if (cleanBase64.length > 14_000_000) {
      res.status(413).json({ error: '圖片檔案過大，請重新拍攝或選擇較小的照片。' });
      return;
    }

    const ai = createGeminiClient();

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        '你是專精台灣手搖飲料菜單辨識的 OCR 專家。請精確辨識圖片中每一款飲料的名稱、分類、杯型與價格，以及加料價目表。所有文字一律輸出繁體中文，價格必須為新台幣正整數。不要遺漏菜單中的項目，也不要捏造不存在的飲料或杯型。請依分類標題的 M、L 標示判斷：只有大杯時 sizes 為 ["L"]，只有中杯時 sizes 為 ["M"]，兩者都有時 sizes 為 ["M","L"]。50:65 或 50/65 表示中杯 50、大杯 65。只有單一價格時，priceM 與 priceL 都填該價格。sugarOptions 與 iceOptions 必須使用菜單印出的甜度與冰量原文，不要改寫成其他店的用語。品項標示可做熱飲時 allowHot 為 true，限冰飲為 false。',
      input: [
        {
          type: 'image',
          mime_type: safeMime,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: '請完整掃描這張飲料菜單圖片，提取店家名稱、電話（如有）、分類、所有飲料品項與中大杯價格，以及加料選項，回傳結構化 JSON。',
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: menuSchema,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: '無法從照片辨識出菜單內容，請確認光線充足並重新拍攝。' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const menu = normalizeMenuData(parsed);

    if (menu.items.length === 0) {
      res.status(422).json({ error: '照片中未偵測到有效的飲料品項，請拉近拍攝菜單文字後再試。' });
      return;
    }

    res.json(menu);
  } catch (err: unknown) {
    console.error('Menu scan failed:', err);
    const message = err instanceof Error ? err.message : '菜單掃描失敗，請稍後再試。';
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({ error: 'Gemini API 金鑰無效或權限不足，請檢查 Settings > Secrets 設定。' });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({ error: '目前掃描請求過於頻繁或額度已滿，請稍後再試。' });
      return;
    }
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

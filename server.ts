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
      description: '店家名稱（繁體中文），若菜單上沒寫請依品項風格合理命名如「掃描菜單」',
    },
    shopPhone: {
      type: 'string',
      description: '菜單上的店家電話（若無則留空字串）',
    },
    menuKind: {
      type: 'string',
      description: '主要以飲料為主填 drink；主要以餐點為主填 meal。混合菜單仍要依品項的 kind 正確區分。',
    },
    categories: {
      type: 'array',
      items: { type: 'string' },
      description: '分類列表，例如：原茶系列、鮮奶拿鐵、便當、套餐',
    },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '品項名稱（繁體中文）' },
          category: { type: 'string', description: '所屬分類，需對應 categories 其中一項' },
          kind: { type: 'string', description: '飲料填 drink，餐點、甜點、小點、麵飯湯品填 meal' },
          priceM: { type: 'number', description: '中杯價格，或餐點的單一價格（新台幣整數）' },
          priceL: { type: 'number', description: '大杯價格；餐點或只有中杯時與 priceM 相同' },
          sizes: {
            type: 'array',
            items: { type: 'string', description: '可選杯型，只能是 M 或 L' },
            description: '飲料實際提供的杯型。餐點不要填 sizes',
          },
          description: { type: 'string', description: '簡短特色說明（15字內，無則留空）' },
          allowHot: { type: 'boolean', description: '飲料是否可做熱飲；餐點填 false' },
          popular: { type: 'boolean', description: '是否為菜單標示推薦、招牌或星號品項' },
        },
        required: ['name', 'category', 'kind', 'priceM', 'priceL', 'description', 'allowHot', 'popular'],
      },
      description: '從菜單辨識出的所有品項（最多 160 項）',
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
      description: '從菜單辨識出的加料或加點；若菜單未列出，請回傳空陣列',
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
      res.status(400).json({ error: '請先拍攝或上傳清晰的菜單照片。' });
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
        '你是辨識台灣菜單的 OCR 專家。請逐欄逐區完整辨識所有品項、分類、類型與價格，不要漏讀左欄、右欄、分欄、甜點或加購區；大型菜單最多可回傳 160 款品項，不要只回傳前幾欄。所有品項名稱和分類一律使用繁體中文，不要把 DE:、HESRAR、HLRRDE、ER/BFL 等 OCR 亂碼回傳成品名；若圖中品名看不清楚，就不要捏造品名，只回傳能確認的品項。價格必須為每欄實際印出的中杯／大杯新台幣正整數，不要把說明文字中的代碼、NT$數字或亂碼當成價格。不要把分類標題、說明文字或加購價誤讀成品項。每個 items 品項都要填 kind：飲料、咖啡、果汁、氣泡飲、茶類填 drink；飯、麵、燉飯、便當、三明治、沙拉、小點、甜點、濃湯填 meal。飲料依 M、L 標示判斷 sizes；餐點不要填 sizes，priceM 與 priceL 都填該品項價格。混合菜單不得因其中餐點就把飲料品項也改成餐點。加購區只能填 toppings；「燕麥奶 +20」不是套餐品項。50:65 或 50/65 表示中杯 50、大杯 65。sugarOptions 與 iceOptions 必須使用菜單印出的原文；沒寫就留空。菜單沒有加料時 toppings 回傳空陣列。若同一行寫成「燉飯 / 義大利麵」且只有一個價格，請拆成兩個品項，兩個價格都填該行價格。',
      input: [
        {
          type: 'image',
          mime_type: safeMime,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: '請完整掃描這張菜單圖片，提取店家名稱、電話（如有）、menuKind、分類、所有品項與價格，以及加料或加點，回傳結構化 JSON。',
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
      res.status(422).json({ error: '照片中未偵測到有效的品項，請拉近拍攝菜單文字後再試。' });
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

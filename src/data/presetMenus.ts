import type { MenuData } from '../types';

// 相對路徑：建置後腳本會內嵌進 index.html，圖片必須跟頁面放在同一層目錄才能載入。
export const ASSETS = {
  heroTeaBar: './src/assets/images/hero_taiwan_tea_bar_1797730506155.jpg',
  bobaMilkTea: './src/assets/images/drink_boba_milk_tea_1797730509601.jpg',
  oolongTea: './src/assets/images/drink_oolong_tea_1797730506767.jpg',
  fruitTea: './src/assets/images/drink_fruit_tea_1797730507904.jpg',
} as const;

export function getDrinkThumbnail(category: string, name: string): string {
  const text = `${category} ${name}`;
  if (
    text.includes('奶') ||
    text.includes('波霸') ||
    text.includes('珍珠') ||
    text.includes('拿鐵') ||
    text.includes('歐蕾') ||
    text.includes('可可') ||
    text.includes('芋') ||
    text.includes('黑糖')
  ) {
    return ASSETS.bobaMilkTea;
  }
  if (
    text.includes('果') ||
    text.includes('柚') ||
    text.includes('檸') ||
    text.includes('百香') ||
    text.includes('柳橙') ||
    text.includes('梅') ||
    text.includes('芒') ||
    text.includes('蘋') ||
    text.includes('莓') ||
    text.includes('多多')
  ) {
    return ASSETS.fruitTea;
  }
  return ASSETS.oolongTea;
}

export const DEFAULT_TEA_MENU: MenuData = {
  shopName: '春山製茶所',
  shopPhone: '02-2771-8892',
  categories: ['原葉純茶', '鮮奶拿鐵', '果韻特調', '芝士奶蓋'],
  toppings: [
    { name: '手作黑糖珍珠', price: 10 },
    { name: '白玉珍珠', price: 10 },
    { name: '古早味粉粿', price: 15 },
    { name: '鮮檸愛玉', price: 10 },
    { name: '嫩仙草凍', price: 10 },
    { name: '手作布丁', price: 15 },
    { name: '海鹽芝士奶蓋', price: 20 },
  ],
  items: [
    {
      id: 'cs_01',
      name: '春山焙火烏龍',
      category: '原葉純茶',
      priceM: 35,
      priceL: 45,
      description: '鹿谷中度炭焙，茶湯琥珀透亮回甘',
      allowHot: true,
      popular: true,
      imageUrl: ASSETS.oolongTea,
    },
    {
      id: 'cs_02',
      name: '高山四季春青茶',
      category: '原葉純茶',
      priceM: 35,
      priceL: 40,
      description: '清雅梔子花香，去冰無糖最解膩',
      allowHot: true,
      popular: true,
      imageUrl: ASSETS.oolongTea,
    },
    {
      id: 'cs_03',
      name: '熟成紅玉紅茶',
      category: '原葉純茶',
      priceM: 40,
      priceL: 50,
      description: '日月潭台茶18號，淡雅薄荷肉桂韻',
      allowHot: true,
      popular: false,
      imageUrl: ASSETS.oolongTea,
    },
    {
      id: 'cs_04',
      name: '茉莉初露綠茶',
      category: '原葉純茶',
      priceM: 35,
      priceL: 40,
      description: '三窨新鮮茉莉，尾韻清爽不澀口',
      allowHot: true,
      popular: false,
      imageUrl: ASSETS.oolongTea,
    },
    {
      id: 'cs_05',
      name: '黑糖波霸鮮奶',
      category: '鮮奶拿鐵',
      priceM: 65,
      priceL: 75,
      description: '手炒黑糖蜜漬珍珠搭配小農鮮乳',
      allowHot: true,
      popular: true,
      imageUrl: ASSETS.bobaMilkTea,
    },
    {
      id: 'cs_06',
      name: '焙烏龍鮮奶拿鐵',
      category: '鮮奶拿鐵',
      priceM: 60,
      priceL: 70,
      description: '厚焙茶香與絲滑鮮奶的黃金比例',
      allowHot: true,
      popular: true,
      imageUrl: ASSETS.bobaMilkTea,
    },
    {
      id: 'cs_07',
      name: '粉粿紅玉鮮奶茶',
      category: '鮮奶拿鐵',
      priceM: 65,
      priceL: 75,
      description: 'Q彈古早味黑糖粉粿，飽足感十足',
      allowHot: true,
      popular: false,
      imageUrl: ASSETS.bobaMilkTea,
    },
    {
      id: 'cs_08',
      name: '大甲芋泥鮮奶',
      category: '鮮奶拿鐵',
      priceM: 70,
      priceL: 80,
      description: '每日慢蒸綿密芋泥，帶有微顆粒口感',
      allowHot: true,
      popular: false,
      imageUrl: ASSETS.bobaMilkTea,
    },
    {
      id: 'cs_09',
      name: '滿杯紅柚翡翠',
      category: '果韻特調',
      priceM: 65,
      priceL: 75,
      description: '新鮮紅寶石葡萄柚果肉配茉莉綠茶',
      allowHot: false,
      popular: true,
      imageUrl: ASSETS.fruitTea,
    },
    {
      id: 'cs_10',
      name: '百香雙響翡翠',
      category: '果韻特調',
      priceM: 60,
      priceL: 70,
      description: '埔里百香原汁加入珍珠與椰果',
      allowHot: false,
      popular: true,
      imageUrl: ASSETS.fruitTea,
    },
    {
      id: 'cs_11',
      name: '柳橙四季青',
      category: '果韻特調',
      priceM: 60,
      priceL: 70,
      description: '台灣鮮榨柳丁汁與四季春交織果香',
      allowHot: false,
      popular: false,
      imageUrl: ASSETS.fruitTea,
    },
    {
      id: 'cs_12',
      name: '海鹽芝士烏龍奶蓋',
      category: '芝士奶蓋',
      priceM: 60,
      priceL: 70,
      description: '綿密微鹹奶霜覆蓋炭焙烏龍茶底',
      allowHot: false,
      popular: true,
      imageUrl: ASSETS.oolongTea,
    },
    {
      id: 'cs_13',
      name: '芝芝葡萄柚綠',
      category: '芝士奶蓋',
      priceM: 75,
      priceL: 85,
      description: '鹹香芝士奶蓋與鮮果茶雙重層次',
      allowHot: false,
      popular: false,
      imageUrl: ASSETS.fruitTea,
    },
  ],
};

export const SAMPLE_SCANNED_MENUS: MenuData[] = [
  DEFAULT_TEA_MENU,
  {
    shopName: '山嵐茶飲・南港店',
    shopPhone: '02-2651-3340',
    categories: ['經典原茶', '醇厚奶茶', '鮮果冰茶'],
    toppings: [
      { name: '白玉珍珠', price: 10 },
      { name: '茶凍', price: 10 },
      { name: '蘆薈', price: 10 },
      { name: '粉角', price: 15 },
      { name: '芝士奶蓋', price: 20 },
    ],
    items: [
      {
        id: 'sl_01',
        name: '山嵐春烏龍',
        category: '經典原茶',
        priceM: 35,
        priceL: 40,
        description: '清香高山春茶，無糖微冰最順口',
        allowHot: true,
        popular: true,
      },
      {
        id: 'sl_02',
        name: '輕焙金萱',
        category: '經典原茶',
        priceM: 35,
        priceL: 45,
        description: '天然淡奶香茶韻',
        allowHot: true,
        popular: true,
      },
      {
        id: 'sl_03',
        name: '琥珀珍珠奶茶',
        category: '醇厚奶茶',
        priceM: 55,
        priceL: 65,
        description: '經典厚奶基底配蜜糖珍珠',
        allowHot: true,
        popular: true,
      },
      {
        id: 'sl_04',
        name: '桂花烏龍拿鐵',
        category: '醇厚奶茶',
        priceM: 60,
        priceL: 70,
        description: '手釀桂花露佐烏龍鮮奶',
        allowHot: true,
        popular: false,
      },
      {
        id: 'sl_05',
        name: '鮮榨檸檬青',
        category: '鮮果冰茶',
        priceM: 55,
        priceL: 65,
        description: '屏東九如檸檬現榨',
        allowHot: false,
        popular: true,
      },
      {
        id: 'sl_06',
        name: '甘蔗青茶',
        category: '鮮果冰茶',
        priceM: 60,
        priceL: 70,
        description: '埔里白甘蔗清甜自然',
        allowHot: false,
        popular: false,
      },
    ],
  },
];

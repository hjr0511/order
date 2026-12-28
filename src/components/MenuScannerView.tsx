import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import type { MenuData, MenuItem, MenuKind } from '../types';
import { scanMenuImage } from '../services/clientMenuScan';
import { imageFilesFromClipboard } from '../utils/clipboardImage';
import { MAX_MENU_SCAN_IMAGES, mergeScannedMenus } from '../utils/mergeMenus';
import { formatItemPrice, itemSizes } from '../utils/menuSizes';
import { applyMenuKind, itemKindOf, looksLikeDrinkItem, looksLikeMealItem, menuKindOf } from '../utils/menuKind';

interface MenuScannerViewProps {
  currentMenu: MenuData;
  isRoomActive: boolean;
  canEditRoomMenu: boolean;
  onApplyMenu: (menu: MenuData) => Promise<void> | void;
}

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片檔案失敗'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        resolve({
          base64: raw.split(',')[1] || '',
          mimeType: file.type || 'image/jpeg',
          previewUrl: raw,
        });
      };
      img.onload = () => {
        const maxSide = 1600;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
);
};

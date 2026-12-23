export type ClipboardImageItem = {
  kind: string;
  type: string;
  getAsFile: () => File | null;
};

export type ClipboardImageSource = {
  files?: ArrayLike<File> | null;
  items?: ArrayLike<ClipboardImageItem> | null;
};

function isImageFile(file: File | null | undefined): file is File {
  return Boolean(file && file.type.startsWith('image/'));
}

export function imageFilesFromClipboard(data: ClipboardImageSource | null | undefined): File[] {
  if (!data) return [];

  const found: File[] = [];
  const seen = new Set<File>();
  const add = (file: File | null | undefined) => {
    if (!isImageFile(file) || seen.has(file)) return;
    seen.add(file);
    found.push(file);
  };

  if (data.files) {
    for (const file of Array.from(data.files)) add(file);
  }

  if (found.length === 0 && data.items) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== 'file' || !item.type.startsWith('image/')) continue;
      add(item.getAsFile());
    }
  }

  return found;
}

export function imageFileFromClipboard(data: ClipboardImageSource | null | undefined): File | null {
  return imageFilesFromClipboard(data)[0] || null;
}

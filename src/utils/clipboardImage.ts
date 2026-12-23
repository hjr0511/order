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

export function imageFileFromClipboard(data: ClipboardImageSource | null | undefined): File | null {
  if (!data) return null;

  if (data.files) {
    for (const file of Array.from(data.files)) {
      if (isImageFile(file)) return file;
    }
  }

  if (data.items) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== 'file' || !item.type.startsWith('image/')) continue;
      const file = item.getAsFile();
      if (isImageFile(file)) return file;
    }
  }

  return null;
}

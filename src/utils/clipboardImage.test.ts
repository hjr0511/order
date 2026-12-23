import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { imageFileFromClipboard, imageFilesFromClipboard } from './clipboardImage';

function imageFile(name: string, type = 'image/png'): File {
  return new File([new Uint8Array([1, 2, 3])], name, { type });
}

describe('imageFileFromClipboard', () => {
  it('returns the first image file from clipboard files', () => {
    const screenshot = imageFile('screenshot.png');
    const found = imageFileFromClipboard({
      files: [new File(['note'], 'note.txt', { type: 'text/plain' }), screenshot],
      items: [],
    });

    assert.equal(found, screenshot);
  });

  it('reads a pasted screenshot from clipboard items when files are empty', () => {
    const screenshot = imageFile('image.png');
    const found = imageFileFromClipboard({
      files: [],
      items: [
        { kind: 'string', type: 'text/plain', getAsFile: () => null },
        { kind: 'file', type: 'image/png', getAsFile: () => screenshot },
      ],
    });

    assert.equal(found, screenshot);
  });

  it('returns every pasted menu image', () => {
    const first = imageFile('page-1.png');
    const second = imageFile('page-2.jpg', 'image/jpeg');
    const found = imageFilesFromClipboard({
      files: [first, new File(['note'], 'note.txt', { type: 'text/plain' }), second],
      items: [],
    });

    assert.deepEqual(found, [first, second]);
  });

  it('returns null when the clipboard has no image', () => {
    const found = imageFileFromClipboard({
      files: [new File(['hello'], 'hello.txt', { type: 'text/plain' })],
      items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
    });

    assert.equal(found, null);
  });
});

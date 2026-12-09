import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { discardTempFile, sweepCaptureCache } from './capture-cache';

const mockExisting = new Set<string>();
const mockDeleted: string[] = [];

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache:' },
  Directory: class {
    readonly path: string;
    constructor(base: string, name: string) {
      this.path = `${base}/${name}`;
    }
    get exists() {
      return mockExisting.has(this.path);
    }
    delete() {
      mockDeleted.push(this.path);
    }
  },
  File: class {
    readonly uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    delete() {
      if (!mockExisting.has(this.uri)) throw new Error('missing');
      mockDeleted.push(this.uri);
    }
  },
}));

beforeEach(() => {
  mockExisting.clear();
  mockDeleted.length = 0;
});

// Security review L-7: no camera or manipulator JPEG survives an interrupted capture.
describe('capture cache', () => {
  it('sweeps the camera and manipulator folders that exist', () => {
    mockExisting.add('cache:/Camera');
    mockExisting.add('cache:/ImageManipulator');
    expect(sweepCaptureCache()).toBe(2);
    expect(mockDeleted).toEqual(['cache:/Camera', 'cache:/ImageManipulator']);
  });

  it('skips folders that are not there', () => {
    mockExisting.add('cache:/Camera');
    expect(sweepCaptureCache()).toBe(1);
    expect(mockDeleted).toEqual(['cache:/Camera']);
  });

  it('discards a temp file and ignores one that is already gone', () => {
    mockExisting.add('file:///cache/Camera/a.jpg');
    discardTempFile('file:///cache/Camera/a.jpg');
    expect(() => discardTempFile('file:///cache/Camera/b.jpg')).not.toThrow();
    expect(mockDeleted).toEqual(['file:///cache/Camera/a.jpg']);
  });
});

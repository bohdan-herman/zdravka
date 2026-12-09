import { Directory, File, Paths } from 'expo-file-system';

/**
 * Cache subfolders where expo-camera and expo-image-manipulator write their
 * temporary JPEGs. Health documents must not stay there as plain files
 * (ADR-0012 § 6, security review L-7).
 */
export const CAPTURE_CACHE_FOLDERS = ['Camera', 'ImageManipulator'] as const;

/** Deletes a temporary camera or manipulator file; a missing file is not an error. */
export function discardTempFile(uri: string): void {
  try {
    new File(uri).delete();
  } catch {
    // Already gone.
  }
}

/**
 * Removes leftovers of a capture that never finished (the app was killed with
 * a photo pending). Runs at start-up, before any capture screen can be open.
 * Returns how many folders were removed.
 */
export function sweepCaptureCache(): number {
  let removed = 0;
  for (const name of CAPTURE_CACHE_FOLDERS) {
    try {
      const folder = new Directory(Paths.cache, name);
      if (!folder.exists) continue;
      folder.delete();
      removed += 1;
    } catch {
      // A folder we cannot touch is not worth blocking the start-up for.
    }
  }
  return removed;
}

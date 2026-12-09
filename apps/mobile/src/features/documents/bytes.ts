/** Hex of a digest, as the API expects it. */
export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A `data:` URI for the viewer; the bytes never touch the file system (ADR-0012 § 6). */
export function dataUri(bytes: Uint8Array, contentType: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${contentType};base64,${btoa(binary)}`;
}

export function formatBytes(byteSize: number): string {
  if (byteSize < 1024 * 1024) return `${Math.max(1, Math.round(byteSize / 1024))} kB`;
  return `${(byteSize / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

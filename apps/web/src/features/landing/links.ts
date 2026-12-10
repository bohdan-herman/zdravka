/** Where the landing page points. */
export const REPO_URL = 'https://github.com/bohdan-herman/zdravka';

/** The Android APK, attached to a GitHub Release so the link outlives EAS artifacts (ADR-0010). */
export const APK_RELEASE_URL = `${REPO_URL}/releases/tag/v0.1.0-preview.1`;
export const APK_URL = `${REPO_URL}/releases/download/v0.1.0-preview.1/zdravka-0.1.0-preview.1.apk`;
export const APK_SIZE = '147 MB';
export const APK_SHA256 = 'e0de28084f14059da16ac4a095851e4c06d0a4ec7f52aea67ddc4700e4f9c188';

/** Id of the demo card "Vyzkoušejte si formulář rodiče" on the landing page. */
export const DEMO_ANCHOR = 'vyzkouset';

export const adrUrl = (file: string) => `${REPO_URL}/blob/main/docs/adr/${file}`;

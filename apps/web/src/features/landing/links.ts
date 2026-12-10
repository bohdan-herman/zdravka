/** Where the landing page points (the repository is public once the author pushes it). */
export const REPO_URL = 'https://github.com/bohdan-herman/zdravka';
export const APK_URL = `${REPO_URL}/releases/latest`;
/** The iPhone recording (Expo Go) is attached to the same release as the APK. */
export const VIDEO_URL = `${REPO_URL}/releases/latest`;
export const adrUrl = (file: string) => `${REPO_URL}/blob/main/docs/adr/${file}`;

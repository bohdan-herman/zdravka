import { inviteQrPayload } from '@zdravka/contracts';
import QRCode from 'qrcode';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

/** QR size and quiet zone from 03 § QR invite: 240, 16 margin, black on white in both themes. */
export const QR_SIZE = 240;
const QUIET_ZONE = 16;
const QR_DARK = '#000000';
const QR_LIGHT = '#ffffff';

/** One SVG path of all dark modules (one node instead of hundreds of rects). */
export function qrPath(text: string): { path: string; modules: number } {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  let path = '';
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(x, y)) path += `M${x} ${y}h1v1h-1z`;
    }
  }
  return { path, modules: modules.size };
}

/**
 * The invite token as a QR code, read only by Zdravka's own scanner. The
 * colours are fixed, not themed: scanners need dark modules on a light
 * ground (documented exception to the colour tokens in 03 § QR invite).
 */
export function InviteQr({ token }: { token: string }) {
  const { path, modules } = useMemo(() => qrPath(inviteQrPayload(token)), [token]);
  const inner = QR_SIZE - QUIET_ZONE * 2;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="QR kód pozvánky. Druhý telefon ho naskenuje v aplikaci Zdravka."
      style={{ width: QR_SIZE, height: QR_SIZE, backgroundColor: QR_LIGHT, padding: QUIET_ZONE }}
    >
      <Svg width={inner} height={inner} viewBox={`0 0 ${modules} ${modules}`} testID="invite-qr">
        <Rect width={modules} height={modules} fill={QR_LIGHT} />
        <Path d={path} fill={QR_DARK} />
      </Svg>
    </View>
  );
}

import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { inviteQrPayload } from '@zdravka/contracts';
import QRCode from 'qrcode';
import { InviteQr, qrPath } from './InviteQr';

const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';

describe('InviteQr', () => {
  it('draws every dark module of the versioned invite payload', () => {
    const { modules } = QRCode.create(inviteQrPayload(TOKEN), { errorCorrectionLevel: 'M' });
    let dark = 0;
    for (let i = 0; i < modules.data.length; i++) dark += modules.data[i] ? 1 : 0;
    const { path, modules: size } = qrPath(inviteQrPayload(TOKEN));
    expect(size).toBe(modules.size);
    expect(path.match(/M/g)).toHaveLength(dark);
  });

  it('is one image for screen readers with an explanation', async () => {
    await render(<InviteQr token={TOKEN} />);
    expect(screen.getByRole('image', { name: /QR kód pozvánky/ })).toBeOnTheScreen();
  });
});

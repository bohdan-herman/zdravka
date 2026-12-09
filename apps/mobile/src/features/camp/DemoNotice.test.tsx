import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { DatabaseProvider } from '../../local-db/database-context';
import type { LocalDatabase } from '../../local-db/open-database';
import { DEMO_NOTICE_TEXT, UNENCRYPTED_TITLE } from '../../ui/Notice';
import { DemoNotice } from './DemoNotice';

function renderIn(mode: LocalDatabase['mode'], isDemo: boolean) {
  const database = { mode, cipherVersion: null } as LocalDatabase;
  return render(
    <DatabaseProvider value={{ database, reopen: () => undefined, lockUnavailable: false, isExpoGo: false }}>
      <DemoNotice camp={{ isDemo }} />
    </DatabaseProvider>,
  );
}

describe('DemoNotice at the end of a tab root (03 § Demo notice, design MJ-10)', () => {
  it('shows the demo line in a demo camp', async () => {
    await renderIn('encrypted', true);
    expect(screen.getByText(DEMO_NOTICE_TEXT)).toBeOnTheScreen();
  });

  it('shows the unencrypted variant in Expo Go', async () => {
    await renderIn('demo-unencrypted', true);
    expect(screen.getByText(UNENCRYPTED_TITLE)).toBeOnTheScreen();
    expect(screen.queryByText(DEMO_NOTICE_TEXT)).not.toBeOnTheScreen();
  });

  it('shows nothing in an own camp', async () => {
    await renderIn('encrypted', false);
    expect(screen.queryByText(DEMO_NOTICE_TEXT)).not.toBeOnTheScreen();
  });
});

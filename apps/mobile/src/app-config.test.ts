import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import config from '../app.config';

const root = join(__dirname, '..');

type PluginEntry = string | [string, Record<string, unknown>];

function pluginOptions(name: string): Record<string, unknown> {
  const entry = (config.plugins as PluginEntry[] | undefined)?.find(
    (plugin) => (Array.isArray(plugin) ? plugin[0] : plugin) === name,
  );
  if (!Array.isArray(entry)) throw new Error(`plugin ${name} has no options`);
  return entry[1];
}

function expectAsset(path: unknown): void {
  expect(typeof path).toBe('string');
  expect(existsSync(join(root, path as string))).toBe(true);
}

// 05 § 6: the APK ships its own icon, splash and notification icon (design B-2).
describe('app.config icons and splash', () => {
  it('wires the app icon and the Android adaptive icon', () => {
    expectAsset(config.icon);
    expectAsset(config.android?.adaptiveIcon?.foregroundImage);
    expectAsset(config.android?.adaptiveIcon?.monochromeImage);
    expect(config.android?.adaptiveIcon?.backgroundColor).toBe('#12773d');
  });

  it('wires the splash image for light and dark and keeps its width', () => {
    const splash = pluginOptions('expo-splash-screen');
    expectAsset(splash.image);
    expectAsset((splash.dark as { image?: string }).image);
    expect(splash.imageWidth).toBe(160);
  });

  it('wires the notification icon and keeps the accent colour', () => {
    const notifications = pluginOptions('expo-notifications');
    expectAsset(notifications.icon);
    expect(notifications.color).toBe('#12773d');
  });
});

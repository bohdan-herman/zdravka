import type { StaffDocumentKind } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { Screen } from '../../ui/Screen';
import { useToast } from '../../ui/Toast';
import { useColors } from '../../ui/theme';
import { CAPTURE_KINDS } from './document-labels';
import { saveCapturedDocument } from './documents-repo';

/** Long side of a stored document photo (same rule as the parent form). */
const MAX_SIDE = 1600;

/** Deletes a temporary camera or manipulator file (ADR-0012 § 6: no plain files with health data). */
function discard(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // Already gone.
  }
}

/**
 * 03 § File capture (native): full-screen camera, then *Použít* / *Znovu*
 * and the kind. The compressed JPEG goes into the encrypted DB at once and
 * every temporary file is deleted.
 */
export function CaptureScreen({ camp, childId }: { camp: LocalCamp; childId: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { database } = useDatabase();
  const { requestSync } = useSync();
  const toast = useToast();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [shot, setShot] = useState<{ uri: string; width: number; height: number } | null>(null);
  const [kind, setKind] = useState<StaffDocumentKind>('health_certificate');
  const [busy, setBusy] = useState(false);

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <Screen>
        <AppText variant="title2">Fotoaparát</AppText>
        <AppText>
          Fotoaparát potřebujeme jen k vyfocení dokumentu dítěte. Fotka zůstane v zašifrované aplikaci.
        </AppText>
        {permission.canAskAgain ? (
          <Button label="Povolit fotoaparát" onPress={() => void requestPermission()} />
        ) : (
          <Button label="Otevřít nastavení" onPress={() => void Linking.openSettings()} />
        )}
        <Button label="Teď ne" variant="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  async function take() {
    const picture = await camera.current?.takePictureAsync({ quality: 1, exif: false });
    if (picture) setShot({ uri: picture.uri, width: picture.width, height: picture.height });
  }

  async function use() {
    if (!shot) return;
    setBusy(true);
    let compressedUri: string | null = null;
    try {
      const longSide = Math.max(shot.width, shot.height);
      const context = ImageManipulator.manipulate(shot.uri);
      if (longSide > MAX_SIDE) {
        context.resize(shot.width >= shot.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
      }
      const image = await context.renderAsync();
      const result = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
      compressedUri = result.uri;
      const bytes = await new File(result.uri).bytes();
      await saveCapturedDocument(database.db, {
        campId: camp.id,
        childId,
        kind,
        bytes,
        contentType: 'image/jpeg',
      });
      toast.show('Dokument uložen');
      requestSync();
      router.back();
    } catch {
      toast.show('Dokument se nepodařilo uložit. Zkuste to znovu.');
    } finally {
      discard(shot.uri);
      if (compressedUri) discard(compressedUri);
      setBusy(false);
    }
  }

  if (shot) {
    return (
      <Screen>
        <AppText variant="title2">Použít fotku?</AppText>
        <ChoiceGroup<StaffDocumentKind>
          label="Druh dokumentu"
          value={kind}
          onChange={setKind}
          options={CAPTURE_KINDS}
        />
        <Button label="Použít" busy={busy} busyLabel="Ukládám" onPress={() => void use()} />
        <Button
          label="Znovu"
          variant="secondary"
          onPress={() => {
            discard(shot.uri);
            setShot(null);
          }}
        />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgInverse }}>
      <CameraView ref={camera} style={{ flex: 1 }} facing="back" />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '18%',
          left: '8%',
          right: '8%',
          bottom: '28%',
          borderWidth: 2,
          borderColor: colors.textInverse,
          borderRadius: theme.radius.md,
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: insets.bottom + theme.space[6],
          left: 0,
          right: 0,
          alignItems: 'center',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Vyfotit"
          onPress={() => void take()}
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            borderWidth: 4,
            borderColor: colors.textInverse,
            backgroundColor: colors.bgRaised,
          }}
        />
      </View>
    </View>
  );
}

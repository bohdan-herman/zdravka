import type { StaffDocumentKind } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { router } from 'expo-router';
import { Flashlight, FlashlightOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Linking, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { Screen } from '../../ui/Screen';
import { useToast } from '../../ui/Toast';
import { haptic } from '../../ui/haptics';
import { useColors } from '../../ui/theme';
import { ComposerFrame, type FrameError } from '../diary/ComposerFrame';
import { discardTempFile } from './capture-cache';
import { CAPTURE_KINDS } from './document-labels';
import { saveCapturedDocument } from './documents-repo';

/** Long side of a stored document photo (same rule as the parent form). */
const MAX_SIDE = 1600;

/** The review photo takes about 60 % of the screen height (03 § File capture). */
const REVIEW_HEIGHT_RATIO = 0.6;
const SHUTTER_SIZE = 72;

const SAVE_FAILED: FrameError = {
  title: 'Dokument se nepodařilo uložit',
  text: 'Fotka zůstala tady. Zkuste to znovu.',
};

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
  const [torch, setTorch] = useState(false);
  const [saveError, setSaveError] = useState<FrameError | null>(null);
  const { height } = useWindowDimensions();
  // Leaving the screen (back, swipe, unmount) with a photo pending must not leave it in the cache (L-7).
  const pending = useRef<string | null>(null);
  useEffect(() => {
    pending.current = shot?.uri ?? null;
  }, [shot]);
  useEffect(
    () => () => {
      if (pending.current) discardTempFile(pending.current);
    },
    [],
  );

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

  function retake() {
    if (shot) discardTempFile(shot.uri);
    setSaveError(null);
    setShot(null);
  }

  async function use() {
    if (!shot) return;
    setBusy(true);
    setSaveError(null);
    let compressedUri: string | null = null;
    let saved = false;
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
      saved = true;
    } catch {
      // Inline above the footer: a toast would sit under the iOS sheet (MJ-11).
      setSaveError(SAVE_FAILED);
      haptic('saveBlocked');
      AccessibilityInfo.announceForAccessibility(`${SAVE_FAILED.title}. ${SAVE_FAILED.text ?? ''}`);
    } finally {
      if (compressedUri) discardTempFile(compressedUri);
      setBusy(false);
    }
    if (!saved) return;
    discardTempFile(shot.uri);
    setShot(null);
    haptic('saved');
    toast.show('Dokument uložen');
    requestSync();
    router.back();
  }

  if (shot) {
    return (
      <ComposerFrame
        error={saveError}
        footer={
          <>
            <Button size="lg" label="Použít" busy={busy} busyLabel="Ukládám" onPress={() => void use()} />
            <Button size="lg" label="Znovu" variant="secondary" disabled={busy} onPress={retake} />
          </>
        }
      >
        <AppText variant="title2" accessibilityRole="header">
          Použít fotku?
        </AppText>
        {/* The medic checks legibility before keeping it (MJ-17); not cached on disk (T-06). */}
        <Image
          source={{ uri: shot.uri }}
          contentFit="contain"
          cachePolicy="none"
          accessibilityLabel="Vyfocený dokument"
          style={{
            height: height * REVIEW_HEIGHT_RATIO,
            borderRadius: theme.radius.md,
            backgroundColor: colors.bgControl,
          }}
        />
        <ChoiceGroup<StaffDocumentKind>
          label="Druh dokumentu"
          value={kind}
          onChange={setKind}
          options={CAPTURE_KINDS}
        />
      </ComposerFrame>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgInverse }}>
      <CameraView ref={camera} style={{ flex: 1 }} facing="back" enableTorch={torch} />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '18%',
          left: '8%',
          right: '8%',
          bottom: '28%',
          borderWidth: theme.borderWidth.focus,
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
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Svítilna"
          accessibilityState={{ checked: torch }}
          onPress={() => setTorch((on) => !on)}
          style={{
            position: 'absolute',
            left: theme.screenMargin,
            width: theme.size.targetPrimary,
            height: theme.size.targetPrimary,
            borderRadius: theme.size.targetPrimary / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: torch ? colors.textInverse : colors.bgInverse,
          }}
        >
          {torch ? (
            <Flashlight size={theme.size.iconMd} color={colors.bgInverse} strokeWidth={theme.iconStroke} />
          ) : (
            <FlashlightOff
              size={theme.size.iconMd}
              color={colors.textInverse}
              strokeWidth={theme.iconStroke}
            />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Vyfotit"
          onPress={() => void take()}
          style={{
            width: SHUTTER_SIZE,
            height: SHUTTER_SIZE,
            borderRadius: SHUTTER_SIZE / 2,
            // Documented exception (design N-8): the shutter ring is twice the focus width.
            borderWidth: theme.borderWidth.focus * 2,
            borderColor: colors.textInverse,
            backgroundColor: colors.bgRaised,
          }}
        />
      </View>
    </View>
  );
}

import { parseInviteQr, UpdateProfileRequest } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ensureSignedIn } from '../../account/session';
import { ApiRequestError } from '../../api/client';
import { staffApi } from '../../api/staff';
import { saveCamp, setCurrentCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { describeError } from '../../ui/errors';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { useColors } from '../../ui/theme';

export function joinErrorText(error: unknown): string {
  if (error instanceof ApiRequestError && error.code === 'invalid_invite') {
    return 'Pozvánka už neplatí. Požádejte zdravotníka o novou.';
  }
  if (error instanceof ApiRequestError && error.code === 'not_demo_camp') {
    return 'V Expo Go se dá připojit jen k ukázkovému táboru.';
  }
  return describeError(error);
}

type Step = 'name' | 'scan' | 'joining';

/** The square guide over the camera (03 § QR invite and scanner). */
const SCAN_GUIDE_SIZE = 260;

/**
 * 04 § A15 + 03 § QR invite and scanner (US-02). The QR is read in the app,
 * never through a URL scheme another app could intercept (T-07).
 */
export function JoinScreen() {
  const colors = useColors();
  const { database } = useDatabase();
  const [permission, requestPermission] = useCameraPermissions();
  const [step, setStep] = useState<Step>('name');
  const [displayName, setDisplayName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const handled = useRef(false);

  function toScanner() {
    if (!UpdateProfileRequest.safeParse({ displayName }).success) {
      setNameError('Napište své jméno, jak ho uvidí tým.');
      return;
    }
    setNameError(null);
    handled.current = false;
    setStep('scan');
  }

  async function join(token: string) {
    setStep('joining');
    try {
      await ensureSignedIn();
      await staffApi.updateProfile(displayName.trim());
      const { camp } = await staffApi.redeemInvite(token, database.mode === 'demo-unencrypted');
      await saveCamp(database.db, camp);
      await setCurrentCamp(database.db, camp.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace('/children');
    } catch (error) {
      setMessage(joinErrorText(error));
      setStep('name');
    }
  }

  function onScanned(data: string) {
    if (handled.current) return;
    const token = parseInviteQr(data);
    if (!token) {
      setMessage('Tohle není kód pozvánky do Zdravky.');
      return;
    }
    handled.current = true;
    setMessage(null);
    void join(token);
  }

  if (step === 'scan' && permission?.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgInverse }}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => onScanned(data)}
        />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: theme.space[6],
            padding: theme.screenMargin,
          }}
        >
          <View
            accessible
            accessibilityLabel="Rámeček pro kód"
            style={{
              width: SCAN_GUIDE_SIZE,
              height: SCAN_GUIDE_SIZE,
              borderRadius: theme.radius.lg,
              borderWidth: theme.borderWidth.focus,
              borderColor: colors.textInverse,
            }}
          />
          <View
            style={{
              backgroundColor: colors.bgInverse,
              borderRadius: theme.radius.md,
              padding: theme.space[3],
            }}
          >
            <AppText tone="inverse" weight="semibold">
              Naskenujte kód z telefonu zdravotníka
            </AppText>
          </View>
          {message ? <Callout variant="warning" title={message} /> : null}
          <Button label="Zrušit" variant="secondary" onPress={() => setStep('name')} />
        </View>
      </View>
    );
  }

  return (
    <Screen>
      <AppText tone="secondary">
        Zdravotník vám na svém telefonu ukáže kód pozvánky (Tábor → Tým → Pozvat). Kód platí 24 hodin.
      </AppText>
      <TextField
        label="Vaše jméno"
        value={displayName}
        onChangeText={setDisplayName}
        helper="Uvidí ho ostatní v týmu."
        error={nameError}
        autoComplete="name"
        textContentType="name"
        maxLength={60}
      />
      {message ? (
        <Callout variant="danger" title="Připojení se nepovedlo">
          {message}
        </Callout>
      ) : null}
      {step === 'scan' && permission && !permission.granted ? (
        <Callout
          variant="info"
          title="Fotoaparát je potřeba ke čtení kódu"
          action={
            permission.canAskAgain ? (
              <Button label="Povolit fotoaparát" onPress={() => void requestPermission()} />
            ) : (
              <AppText variant="footnote" tone="info">
                Povolte fotoaparát pro Zdravku v nastavení telefonu.
              </AppText>
            )
          }
        >
          Zdravka používá fotoaparát jen k naskenování pozvánky. Nic nefotí ani neukládá.
        </Callout>
      ) : null}
      <Button
        label="Naskenovat kód"
        busyLabel="Připojuji"
        busy={step === 'joining'}
        size="lg"
        onPress={toScanner}
      />
    </Screen>
  );
}

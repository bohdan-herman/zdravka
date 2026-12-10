import type { ExpoConfig } from 'expo/config';
import { colorsFor } from '@zdravka/tokens/native';

/**
 * iOS runs only in Expo Go (ADR-0001), where config plugins have no effect;
 * they apply to the Android builds from EAS. The code detects at runtime what
 * the binary provides (ADR-0012).
 */
// Read in Node at build time (EAS), not inlined into the app bundle.
const buildEnv = process.env as { GOOGLE_SERVICES_JSON?: string };
const googleServicesFile = buildEnv.GOOGLE_SERVICES_JSON;

const config: ExpoConfig = {
  name: 'Zdravka',
  slug: 'zdravka',
  owner: 'hermanbohdan50',
  scheme: 'zdravka',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  // App icon, splash and notification icon: docs/design/05-native-platforms.md § 6.
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'io.github.bohdanherman.zdravka',
    supportsTablet: true,
  },
  android: {
    package: 'io.github.bohdanherman.zdravka',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon-foreground.png',
      monochromeImage: './assets/adaptive-icon-monochrome.png',
      backgroundColor: colorsFor('light').accentSolid,
    },
    // Health data must not leave the device through Android backups (T-05).
    allowBackup: false,
    // Dose reminders (ADR-0009): SCHEDULE_EXACT_ALARM is user-granted, never USE_EXACT_ALARM.
    permissions: ['POST_NOTIFICATIONS', 'SCHEDULE_EXACT_ALARM'],
    blockedPermissions: ['android.permission.USE_EXACT_ALARM'],
    // Remote push (ADR-0009, FCM V1): EAS provides google-services.json as the
    // file environment variable GOOGLE_SERVICES_JSON; it is never committed.
    // Without it the build has no FCM and push registration fails silently.
    ...(googleServicesFile ? { googleServicesFile } : {}),
  },
  plugins: [
    'expo-router',
    [
      'expo-build-properties',
      {
        android: {
          // R8 in release builds removed the no-argument constructor of
          // WorkManager's Room database (used by expo-background-task), which
          // Room creates by reflection: the APK crashed at start with
          // NoSuchMethodException WorkDatabase_Impl.<init>. Keep Room databases.
          extraProguardRules: [
            '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
            '-keep class androidx.work.impl.WorkDatabase_Impl { *; }',
          ].join('\n'),
        },
      },
    ],
    ['expo-sqlite', { useSQLCipher: true }],
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        backgroundColor: colorsFor('light').bgCanvas,
        dark: { image: './assets/splash-icon-dark.png', backgroundColor: colorsFor('dark').bgCanvas },
        imageWidth: 160,
      },
    ],
    '@react-native-community/datetimepicker',
    ['expo-notifications', { icon: './assets/notification-icon.png', color: colorsFor('light').accentSolid }],
    [
      'expo-camera',
      {
        cameraPermission: 'Zdravka používá fotoaparát ke skenování pozvánky do týmu a k focení dokladů.',
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-local-authentication',
      { faceIDPermission: 'Zdravka se odemyká obličejem, aby zdravotní údaje dětí neviděl nikdo cizí.' },
    ],
  ],
  extra: {
    // EAS project (Android builds); not a secret.
    eas: { projectId: '1f342a2b-5dcd-48a2-a7d9-379f9a1b782b' },
  },
};

export default config;

// update.ts — on start, check version.json in the public release; if newer, ask to update.
import { Alert, Linking, Platform } from 'react-native';
import { STRINGS, type Lang } from './i18n';
import { BUILD, UPDATE_BASE } from './version';

export async function checkForUpdate(lang: Lang, manual = false) {
  const t = STRINGS[lang];
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(UPDATE_BASE + 'version.json?t=' + Date.now(), { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const info: { build: number; notes?: string; apk?: string } = await r.json();
    if (!(info.build > BUILD)) {
      if (manual) Alert.alert(t.upToDate, `${t.version} ${BUILD}`);
      return;
    }
    const apk = UPDATE_BASE + (info.apk ?? 'AI-Glasses-Hub.apk');
    Alert.alert(t.updateTitle, `${t.version} ${BUILD} → ${info.build}\n\n${info.notes ?? ''}`.trim(), [
      { text: t.later, style: 'cancel' },
      {
        text: t.updateNow,
        onPress: () => {
          if (Platform.OS === 'android') Linking.openURL(apk);
          else Alert.alert(t.updateTitle, t.iosUpdate);
        },
      },
    ]);
  } catch {
    if (manual) Alert.alert(t.updateFailed);
  }
}

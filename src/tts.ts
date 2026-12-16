import * as Speech from 'expo-speech';
import { TTS_LANG, type Lang } from './i18n';

export function say(text: string, lang: Lang, rate = 1.0): Promise<void> {
  return new Promise((resolve) => {
    Speech.stop();
    Speech.speak(text, {
      language: TTS_LANG[lang],
      rate,
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: () => resolve(),
    });
  });
}

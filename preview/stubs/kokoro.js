// Web preview stub for src/kokoro.ts
export const supported = () => false;
export let lastError = '';
export const load = () => Promise.reject(new Error('web'));
export const speak = () => Promise.resolve(false);
export const stop = async () => {};
export const VOICES = {
  zh: [{ sid: 3, female: true }, { sid: 10, female: true }, { sid: 30, female: true }, { sid: 50, female: true },
    { sid: 58, female: false }, { sid: 60, female: false }, { sid: 70, female: false }, { sid: 90, female: false }],
  en: [{ sid: 0, female: true, accent: 'us' }, { sid: 1, female: true, accent: 'us' }, { sid: 2, female: true, accent: 'gb' }],
};

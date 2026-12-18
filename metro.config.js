const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('bin'); // whisper model bundled in the app

// Web is only used for UI previews/screenshots: swap native-only modules for stubs.
const WEB_STUBS = {
  'react-native-ble-plx': 'preview/stubs/ble.js',
  'whisper.rn': 'preview/stubs/whisper.js',
  'expo-speech-recognition': 'preview/stubs/sr.js',
};
const orig = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) => {
  if (platform === 'web') {
    if (WEB_STUBS[name]) return { type: 'sourceFile', filePath: path.join(__dirname, WEB_STUBS[name]) };
    if (/(^|\/)kokoro$/.test(name)) return { type: 'sourceFile', filePath: path.join(__dirname, 'preview/stubs/kokoro.js') };
    if (name.endsWith('ggml-base-q5_1.bin')) return { type: 'sourceFile', filePath: path.join(__dirname, 'preview/stubs/model.js') };
  }
  return (orig ?? ctx.resolveRequest)(ctx, name, platform);
};
module.exports = config;

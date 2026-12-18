// Copies the offline Kokoro voice (downloaded by CI into assets/tts/kokoro) into the Android APK
// assets at models/kokoro, where react-native-sherpa-onnx loads it from.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

module.exports = function withKokoroAssets(config) {
  return withDangerousMod(config, ['android', (cfg) => {
    const root = cfg.modRequest.projectRoot;
    const src = path.join(root, 'assets', 'tts', 'kokoro');
    const dst = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'assets', 'models', 'kokoro');
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.cpSync(src, dst, { recursive: true });
      console.log('[withKokoroAssets] bundled Kokoro voice into', dst);
    } else {
      console.warn('[withKokoroAssets] assets/tts/kokoro not found; the AI voice will not be bundled');
    }
    return cfg;
  }]);
};

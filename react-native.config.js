// The offline Kokoro voice is Android-only for now: don't link its native code into the iPhone app.
module.exports = {
  dependencies: {
    'react-native-sherpa-onnx': { platforms: { ios: null } },
    '@dr.pogodin/react-native-fs': { platforms: { ios: null } },
  },
};

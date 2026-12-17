// Web preview only: fake Bluetooth that reports "connected".
class BleManager {
  onStateChange(cb) { setTimeout(() => cb('PoweredOn'), 10); return { remove() {} }; }
  startDeviceScan(_u, _o, cb) { setTimeout(() => cb(null, { name: 'AI-Ring', id: 'x', serviceUUIDs: [], connect: async () => fake }), 50); }
  stopDeviceScan() {}
  onDeviceDisconnected() { return { remove() {} }; }
  destroy() {}
}
const fake = { name: 'AI-Ring', id: 'x', discoverAllServicesAndCharacteristics: async () => {}, monitorCharacteristicForService: () => ({ remove() {} }),
  writeCharacteristicWithoutResponseForService: async () => {}, cancelConnection: async () => {} };
module.exports = { BleManager, State: { PoweredOn: 'PoweredOn', PoweredOff: 'PoweredOff', Unauthorized: 'Unauthorized' } };

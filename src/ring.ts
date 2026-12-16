// ring.ts — connect to the "AI-Ring" over Bluetooth LE (same contract as pc_host/ring_ble.py).
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, Device, State, Subscription } from 'react-native-ble-plx';
import { b64ToStr, strToB64 } from './b64';

export const RING_NAME = 'AI-Ring';
export const SERVICE = '8f0e0001-6c1d-4f3a-9b2e-5a7c3d1e0b42';
export const TAP = '8f0e0002-6c1d-4f3a-9b2e-5a7c3d1e0b42';   // notify: TAP | DOUBLE | HOLD | RELEASE
export const BUZZ = '8f0e0003-6c1d-4f3a-9b2e-5a7c3d1e0b42';  // write: 1 | 2 | think | 0 | err

export type RingStatus = 'scanning' | 'connected' | 'btOff' | 'btDenied';
export type BuzzCmd = '1' | '2' | 'think' | '0' | 'err';

export class Ring {
  private manager = new BleManager();
  private device: Device | null = null;
  private subs: Subscription[] = [];
  private stopped = false;
  private scanTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private onEvent: (ev: string) => void,
    private onStatus: (s: RingStatus, name?: string) => void,
  ) {}

  get connected() {
    return this.device !== null;
  }

  async start() {
    if (!(await this.requestPermissions())) {
      this.onStatus('btDenied');
      return;
    }
    this.subs.push(
      this.manager.onStateChange((state) => {
        if (state === State.PoweredOn) this.scan();
        else if (state === State.PoweredOff) this.onStatus('btOff');
        else if (state === State.Unauthorized) this.onStatus('btDenied');
      }, true),
    );
  }

  stop() {
    this.stopped = true;
    this.subs.forEach((s) => s.remove());
    this.manager.stopDeviceScan();
    this.device?.cancelConnection().catch(() => {});
    this.manager.destroy();
  }

  private async requestPermissions(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    if ((Platform.Version as number) >= 31) {
      const r = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      ]);
      return Object.values(r).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
    }
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    return r === PermissionsAndroid.RESULTS.GRANTED;
  }

  private scan() {
    if (this.stopped || this.device) return;
    this.onStatus('scanning');
    this.manager.stopDeviceScan();
    this.manager.startDeviceScan(null, { allowDuplicates: false }, (err, dev) => {
      if (err) {
        this.retryLater();
        return;
      }
      if (!dev) return;
      const isRing = dev.name === RING_NAME || dev.localName === RING_NAME ||
        (dev.serviceUUIDs ?? []).some((u) => u.toLowerCase() === SERVICE);
      if (isRing) {
        this.manager.stopDeviceScan();
        this.connect(dev);
      }
    });
  }

  private retryLater(ms = 3000) {
    this.manager.stopDeviceScan();
    if (this.scanTimer) clearTimeout(this.scanTimer);
    this.scanTimer = setTimeout(() => this.scan(), ms);
  }

  private async connect(dev: Device) {
    try {
      const d = await dev.connect({ timeout: 10000 });
      await d.discoverAllServicesAndCharacteristics();
      this.device = d;
      const disc = this.manager.onDeviceDisconnected(d.id, () => {
        disc.remove();
        mon.remove();
        this.device = null;
        this.retryLater();
      });
      const mon = d.monitorCharacteristicForService(SERVICE, TAP, (err, ch) => {
        if (err || !ch?.value) return;
        const msg = b64ToStr(ch.value).trim().toUpperCase();
        if (msg) this.onEvent(msg);
      });
      this.onStatus('connected', d.name ?? RING_NAME);
      this.buzz('1'); // one short buzz = link is up
    } catch {
      this.device = null;
      this.retryLater();
    }
  }

  async buzz(cmd: BuzzCmd) {
    const d = this.device;
    if (!d) return;
    try {
      await d.writeCharacteristicWithoutResponseForService(SERVICE, BUZZ, strToB64(cmd));
    } catch {
      try {
        await d.writeCharacteristicWithResponseForService(SERVICE, BUZZ, strToB64(cmd));
      } catch {}
    }
  }
}

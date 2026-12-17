// hub.ts — the "brain", same state machine as pc_host/main.py:
//   TAP → photo + "what is this?"   DOUBLE → remember scene
//   HOLD → glasses start recording   RELEASE → stop, STT + photo → DeepSeek → speak
// Every action becomes a history Entry (photo + heard text + AI answer) that the UI shows live.
import * as ai from './ai';
import * as glasses from './glasses';
import { now, savePhoto, type Entry, type Kind } from './history';
import { STRINGS } from './i18n';
import type { BuzzCmd } from './ring';
import { addMemory, loadMemories, type Settings } from './settings';
import * as stt from './stt';
import { say } from './tts';

const MIN_SECONDS = 0.5;
const MAX_SECONDS = 30;

export class Hub {
  busy = false;
  recording = false;
  private starting = false;
  private releaseEarly = false;
  private recordTimer: ReturnType<typeof setTimeout> | null = null;
  private current: Entry | null = null;
  private lastB64 = '';

  constructor(
    private settings: () => Settings,
    private buzz: (c: BuzzCmd) => void,
    private onEntry: (e: Entry) => void,   // called whenever an entry is created or changes
    private onState: () => void,
  ) {}

  private get t() {
    return STRINGS[this.settings().lang];
  }

  private begin(kind: Kind, patch: Partial<Entry> = {}) {
    const id = String(Date.now());
    this.current = { id, time: now(), kind, pending: true, ...patch };
    this.onEntry(this.current);
  }

  private set(patch: Partial<Entry>) {
    if (!this.current) return;
    this.current = { ...this.current, ...patch };
    this.onEntry(this.current);
  }

  private speak(text: string) {
    const s = this.settings();
    return say(text, s.lang, s.speechRate, s.lang === 'zh' ? s.voiceZh : s.voiceEn);
  }

  private setBusy(b: boolean) {
    this.busy = b;
    this.onState();
  }

  private async photo(): Promise<string> {
    const { bytes, b64 } = await glasses.capture(this.settings().glassesHost);
    this.lastB64 = b64;
    const uri = await savePhoto(this.current?.id ?? String(Date.now()), bytes).catch(() => undefined);
    this.set({ photo: uri });
    return b64;
  }

  /** Entry point for ring events and on-screen buttons. */
  async handle(ev: string, arg = '') {
    if (ev === 'RELEASE') {
      if (this.starting) {
        this.releaseEarly = true;
        return;
      }
      if (!this.recording) return;
      await this.safely(() => this.voiceQuestion());
      return;
    }
    if (this.busy) return;
    this.setBusy(true);
    if (ev === 'HOLD') {
      this.starting = true;
      this.releaseEarly = false;
      const ok = await this.safely(() => this.startRecording(), true);
      this.starting = false;
      if (!ok) this.recording = false;
      else if (this.releaseEarly) await this.handle('RELEASE');
      return;
    }
    await this.safely(async () => {
      if (ev === 'TAP') await this.photoQuestion('tap', this.t.default_question);
      else if (ev === 'ASK') await this.photoQuestion('ask', arg || this.t.default_question);
      else if (ev === 'DOUBLE') await this.remember();
      else if (ev === 'MEMQ') await this.memoryQuestion(arg);
    });
  }

  private async safely(fn: () => Promise<void>, keepBusy = false): Promise<boolean> {
    try {
      await fn();
      this.set({ pending: false });
      return true;
    } catch (e: any) {
      keepBusy = false;
      if (this.recording) {
        this.recording = false;
        glasses.audioStop(this.settings().glassesHost).catch(() => {});
      }
      this.buzz('err');
      const msg = String(e?.message ?? e);
      const t = this.t;
      let spoken = t.error;
      if (msg === t.needModel || msg === t.needKey) spoken = msg;
      else if (msg.startsWith('glasses:')) spoken = t.glassesDown;
      else if (/DeepSeek 40[13]/.test(msg)) spoken = t.badKey;
      if (this.current) this.set({ pending: false, error: spoken === t.error ? msg : `${spoken}\n(${msg})` });
      else this.begin('tap', { pending: false, error: msg });
      await this.speak(spoken);
      return false;
    } finally {
      if (!keepBusy) this.setBusy(false);
    }
  }

  private async photoQuestion(kind: Kind, question: string) {
    const s = this.settings();
    this.begin(kind, { question });
    this.buzz('1');
    const jpeg = await this.photo();
    this.buzz('think');
    const answer = await ai.ask(s, jpeg, question);
    this.buzz('0');
    this.set({ answer });
    await this.speak(answer);
  }

  private async startRecording() {
    this.begin('voice');
    if (!stt.ready()) throw new Error(this.t.needModel);
    await glasses.audioStart(this.settings().glassesHost);
    this.recording = true;
    this.onState();
    this.buzz('1'); // short buzz = start talking
    if (this.recordTimer) clearTimeout(this.recordTimer);
    this.recordTimer = setTimeout(() => this.recording && this.handle('RELEASE'), MAX_SECONDS * 1000);
  }

  private async voiceQuestion() {
    const s = this.settings();
    this.recording = false;
    if (this.recordTimer) clearTimeout(this.recordTimer);
    this.onState();
    const raw = await glasses.audioStop(s.glassesHost);
    const { wav, seconds } = glasses.normalizeWav(raw);
    if (seconds < MIN_SECONDS) {
      this.buzz('err');
      this.set({ error: this.t.tooShort });
      await this.speak(this.t.tooShort);
      return;
    }
    this.buzz('think');
    // speech-to-text and photo at the same time, to save time
    const [question] = await Promise.all([
      stt.transcribe(wav, s.lang).then((q) => {
        this.set({ heard: q || '…' });
        return q;
      }),
      this.photo(),
    ]);
    if (!question) {
      this.buzz('err');
      this.set({ error: this.t.notHeard });
      await this.speak(this.t.notHeard);
      return;
    }
    const jpeg = this.lastB64;
    const answer = await ai.ask(s, jpeg, question);
    this.buzz('0');
    this.set({ answer });
    await this.speak(answer);
  }


  private async remember() {
    const s = this.settings();
    this.begin('remember', { question: this.t.remember });
    this.buzz('1');
    const jpeg = await this.photo();
    this.buzz('think');
    const desc = await ai.describeForMemory(s, jpeg);
    await addMemory(desc);
    this.buzz('2');
    this.set({ answer: desc });
    await this.speak(this.t.remembered);
  }

  private async memoryQuestion(question: string) {
    const s = this.settings();
    this.begin('memory', { question });
    this.buzz('think');
    const answer = await ai.askMemory(s, question, await loadMemories());
    this.buzz('0');
    this.set({ answer });
    await this.speak(answer);
  }
}

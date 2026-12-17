// hub.ts — the "brain", same state machine as pc_host/main.py:
//   TAP → photo + "what is this?"   DOUBLE → remember scene
//   HOLD → glasses start recording   RELEASE → stop, STT + photo → DeepSeek → speak
import * as ai from './ai';
import * as glasses from './glasses';
import { STRINGS } from './i18n';
import type { BuzzCmd } from './ring';
import { addMemory, loadMemories, type Settings } from './settings';
import * as stt from './stt';
import { say } from './tts';

export type LogEntry = { id: number; who: 'you' | 'assistant' | 'system'; text: string; time: string };

const MIN_SECONDS = 0.5;
const MAX_SECONDS = 30;

export class Hub {
  busy = false;
  recording = false;
  private starting = false;
  private releaseEarly = false;
  private recordTimer: ReturnType<typeof setTimeout> | null = null;
  private nextId = 1;

  constructor(
    private settings: () => Settings,
    private buzz: (c: BuzzCmd) => void,
    private onLog: (e: LogEntry) => void,
    private onState: () => void,
  ) {}

  private get t() {
    return STRINGS[this.settings().lang];
  }

  log(who: LogEntry['who'], text: string) {
    const d = new Date();
    this.onLog({ id: this.nextId++, who, text, time: d.toTimeString().slice(0, 8) });
  }

  private speak(text: string) {
    const s = this.settings();
    return say(text, s.lang, s.speechRate, s.lang === 'zh' ? s.voiceZh : s.voiceEn);
  }

  private setBusy(b: boolean) {
    this.busy = b;
    this.onState();
  }

  /** Entry point for ring events and on-screen buttons. */
  async handle(ev: string, arg = '') {
    if (ev === 'RELEASE') {
      if (this.starting) {
        this.releaseEarly = true; // released before the glasses finished starting
        return;
      }
      if (!this.recording) return;
      await this.safely(() => this.voiceQuestion());
      return;
    }
    if (this.busy) {
      this.log('system', `${this.t.busy} (${ev})`);
      return;
    }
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
      if (ev === 'TAP') await this.photoQuestion(this.t.default_question);
      else if (ev === 'ASK') await this.photoQuestion(arg || this.t.default_question);
      else if (ev === 'DOUBLE') await this.remember();
      else if (ev === 'MEMQ') await this.memoryQuestion(arg);
    });
  }

  private async safely(fn: () => Promise<void>, keepBusy = false): Promise<boolean> {
    try {
      await fn();
      return true;
    } catch (e: any) {
      keepBusy = false;
      this.log('system', '❌ ' + (e?.message ?? String(e)));
      if (this.recording) {
        this.recording = false;
        glasses.audioStop(this.settings().glassesHost).catch(() => {});
      }
      this.buzz('err');
      const msg = String(e?.message ?? '');
      const t = this.t;
      // say WHY it failed, not just "error"
      let spoken = t.error;
      if (msg === t.needModel || msg === t.needKey) spoken = msg;
      else if (/abort|network|HTTP|fetch|photo/i.test(msg) && !/DeepSeek/.test(msg)) spoken = t.glassesDown;
      else if (/DeepSeek 401|DeepSeek 403/.test(msg)) spoken = t.badKey;
      await this.speak(spoken);
      return false;
    } finally {
      if (!keepBusy) this.setBusy(false);
    }
  }

  private async photoQuestion(question: string) {
    const s = this.settings();
    this.log('you', '📷 ' + question);
    this.buzz('1');
    const jpeg = await glasses.capture(s.glassesHost);
    this.buzz('think');
    const answer = await ai.ask(s, jpeg, question);
    this.buzz('0');
    this.log('assistant', answer);
    await this.speak(answer);
  }

  private async startRecording() {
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
      await this.speak(this.t.tooShort);
      return;
    }
    this.buzz('think');
    // speech-to-text and photo at the same time, to save time
    const [question, jpeg] = await Promise.all([stt.transcribe(wav, s.lang), glasses.capture(s.glassesHost)]);
    if (!question) {
      this.buzz('err');
      this.log('system', this.t.notHeard);
      await this.speak(this.t.notHeard);
      return;
    }
    this.log('you', '🎙️ ' + question);
    const answer = await ai.ask(s, jpeg, question);
    this.buzz('0');
    this.log('assistant', answer);
    await this.speak(answer);
  }

  private async remember() {
    const s = this.settings();
    this.log('you', '💾 ' + this.t.remember);
    this.buzz('1');
    const jpeg = await glasses.capture(s.glassesHost);
    this.buzz('think');
    const desc = await ai.describeForMemory(s, jpeg);
    await addMemory(desc);
    this.buzz('2');
    this.log('assistant', desc);
    await this.speak(this.t.remembered);
  }

  private async memoryQuestion(question: string) {
    const s = this.settings();
    this.log('you', '🧠 ' + question);
    this.buzz('think');
    const answer = await ai.askMemory(s, question, await loadMemories());
    this.buzz('0');
    this.log('assistant', answer);
    await this.speak(answer);
  }
}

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
import * as live from './livestt';
import { say, stopSpeaking } from './tts';
import type { Turn } from './ai';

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
  private earlyPhoto: Promise<string | null> | null = null;
  private liveMode = false; // this recording uses the phone's live recognizer

  constructor(
    private settings: () => Settings,
    private buzz: (c: BuzzCmd) => void,
    private onEntry: (e: Entry) => void,   // called whenever an entry is created or changes
    private onState: () => void,
    private recent: () => Entry[] = () => [],  // newest first
  ) {}

  /** The last few finished exchanges (last 10 minutes), oldest first, so the AI can follow up. */
  private context(): Turn[] {
    const cutoff = Date.now() - 10 * 60 * 1000;
    const turns: Turn[] = [];
    for (const e of this.recent()) {
      if (e.id === this.current?.id || e.pending || e.error) continue;
      if (Number(e.id) < cutoff || turns.length >= 8) break;
      const q = e.heard || e.question;
      if (!q || !e.answer || e.kind === 'remember') continue;
      turns.unshift({ role: 'assistant', text: e.answer });
      turns.unshift({ role: 'user', text: q });
    }
    return turns;
  }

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

  /** Speak answer sentences one after another as they stream in; returns when all are spoken. */
  private async streamAnswer(jpeg: string, question: string, t0: number, marks: string[]) {
    const s = this.settings();
    let last: Promise<void> = Promise.resolve();
    let first = true;
    const answer = await ai.askStream(s, jpeg, question, this.context(), (sentence) => {
      let onStart: (() => void) | undefined;
      if (first) {
        first = false;
        this.buzz('0');
        marks.push(`${this.t.tAiFirst} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        this.set({ timing: marks.join(' · ') });
        onStart = () => {
          marks.push(`${this.t.tFirstVoice} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
          this.set({ timing: marks.join(' · ') });
        };
      }
      last = say(sentence, this.settings(), { onStart });
    });
    this.set({ answer });
    ai.learn(s, question, answer); // background: remember lasting facts about the user
    await last;
  }

  private speak(text: string) {
    return say(text, this.settings());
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
        if (this.liveMode) live.cancel();
        else glasses.audioStop(this.settings().glassesHost).catch(() => {});
      }
      this.buzz('err');
      const msg = String(e?.message ?? e);
      const t = this.t;
      let spoken = t.error;
      if (msg === t.needModel || msg === t.needKey || msg === t.needUrl) spoken = msg;
      else if (msg.startsWith('glasses:')) spoken = t.glassesDown;
      else if (/^AI 40[13]/.test(msg)) spoken = t.badKey;
      else if (/^AI \(/.test(msg)) spoken = t.aiDown;
      if (this.current) this.set({ pending: false, error: spoken === t.error ? msg : `${spoken}\n(${msg})` });
      else this.begin('tap', { pending: false, error: msg });
      await this.speak(spoken);
      return false;
    } finally {
      if (!keepBusy) this.setBusy(false);
    }
  }

  private async photoQuestion(kind: Kind, question: string) {
    this.begin(kind, { question });
    const t0 = Date.now();
    this.buzz('1');
    const jpeg = await this.photo();
    const marks = [`${this.t.tPhoto} ${((Date.now() - t0) / 1000).toFixed(1)}s`];
    this.buzz('think');
    await this.streamAnswer(jpeg, question, t0, marks);
  }

  private async startRecording() {
    stopSpeaking(); // talking over the AI interrupts it
    this.begin('voice');
    const s = this.settings();
    this.liveMode = s.micSource === 'phone' && live.available();
    if (this.liveMode) {
      await live.begin(s.lang, (text) => this.set({ heard: text }));
    } else {
      if (!stt.ready()) throw new Error(this.t.needModel);
      await glasses.audioStart(s.glassesHost);
    }
    this.recording = true;
    this.onState();
    this.buzz('1'); // short buzz = start talking
    // take the photo right away while the user is talking, so it's ready on release
    this.earlyPhoto = this.photo().catch(() => null);
    if (this.recordTimer) clearTimeout(this.recordTimer);
    this.recordTimer = setTimeout(() => this.recording && this.handle('RELEASE'), MAX_SECONDS * 1000);
  }

  private async voiceQuestion() {
    const s = this.settings();
    this.recording = false;
    if (this.recordTimer) clearTimeout(this.recordTimer);
    this.onState();
    const t0 = Date.now();
    const sec = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
    if (this.liveMode) return this.liveQuestion(t0, sec);
    const raw = await glasses.audioStop(s.glassesHost);
    const marks = [`${this.t.tAudio} ${sec()}`];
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
        marks.push(`${this.t.tStt} ${sec()}`);
        this.set({ heard: q || '…', timing: marks.join(' · ') });
        return q;
      }),
      (this.earlyPhoto ?? Promise.resolve(null)).then((p) => p ?? this.photo()),
    ]);
    this.earlyPhoto = null;
    if (!question) {
      this.buzz('err');
      this.set({ error: this.t.notHeard });
      await this.speak(this.t.notHeard);
      return;
    }
    await this.streamAnswer(this.lastB64, question, t0, marks);
  }


  /** Phone mic path: the text is already (almost) there when the button is released. */
  private async liveQuestion(t0: number, sec: () => string) {
    const [question, early] = await Promise.all([live.finish(), this.earlyPhoto ?? Promise.resolve(null)]);
    this.earlyPhoto = null;
    const marks = [`${this.t.tStt} ${sec()}`];
    this.set({ heard: question || '…', timing: marks.join(' · ') });
    if (!question) {
      this.buzz('err');
      this.set({ error: this.t.notHeard });
      await this.speak(this.t.notHeard);
      return;
    }
    this.buzz('think');
    const jpeg = early ?? (await this.photo());
    await this.streamAnswer(jpeg, question, t0, marks);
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
    let last: Promise<void> = Promise.resolve();
    const answer = await ai.askMemory(s, question, await loadMemories(), (sentence) => {
      this.buzz('0');
      last = this.speak(sentence);
    });
    this.set({ answer });
    await last;
  }
}

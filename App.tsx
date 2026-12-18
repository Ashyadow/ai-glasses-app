import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, Easing, Image, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Switch, Text, TextInput, View, type ScrollViewInstance,
} from 'react-native';
import * as ai from './src/ai';
import { playFile, writeTemp } from './src/audio';
import * as cloud from './src/cloudtts';
import { clearFacts, deleteFact, loadFacts, type Fact } from './src/facts';
import * as glasses from './src/glasses';
import * as kokoro from './src/kokoro';
import { DEFAULT_PROMPT, promptText } from './src/prompt';
import { PROVIDERS, providerById } from './src/providers';
import { clearHistory, loadHistory, saveHistory, type Entry } from './src/history';
import { Hub } from './src/hub';
import { STRINGS, type Lang } from './src/i18n';
import * as live from './src/livestt';
import { Ring, type RingStatus } from './src/ring';
import {
  activeAI, clearMemories, defaultSettings, loadMemories, loadSettings, saveSettings, type Memory, type Settings,
} from './src/settings';
import * as stt from './src/stt';
import { say, stopSpeaking, voicesFor, type VoiceInfo } from './src/tts';
import { C, GRAD, MONO } from './src/ui/theme';
import { UI } from './src/ui/strings';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkForUpdate } from './src/update';
import { BUILD } from './src/version';

type Page = 'main' | 'settings' | 'glasses' | 'glove' | 'model';
type ModelState = 'copying' | 'loading' | 'ready' | 'error';

function KeepAwake() {
  useKeepAwake();
  return null;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppInner />
    </SafeAreaProvider>
  );
}

/** Space for the status bar on top and the phone's own navigation buttons at the bottom. */
function useEdges() {
  const i = useSafeAreaInsets();
  return { top: Math.max(i.top, Platform.OS === 'ios' ? 44 : 24) + 12, bottom: Math.max(i.bottom, Platform.OS === 'ios' ? 20 : 0) + 12 };
}

function AppInner() {
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [loaded, setLoaded] = useState(false);
  const [page, setPage] = useState<Page>('main');
  const [ringStatus, setRingStatus] = useState<RingStatus>('scanning');
  const [ringName, setRingName] = useState('');
  const [glassesOk, setGlassesOk] = useState<boolean | null>(null);
  const [model, setModel] = useState<ModelState>('loading');
  const [history, setHistory] = useState<Entry[]>([]);
  const historyRef = useRef<Entry[]>([]);
  const [viewer, setViewer] = useState<string | null>(null);
  const [, force] = useState(0);
  const [voiceState, setVoiceState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const loadVoice = () => {
    setVoiceState((v) => (v === 'ready' ? v : 'loading'));
    kokoro.load().then(() => setVoiceState('ready')).catch(() => setVoiceState('error'));
  };

  const ringRef = useRef<Ring | null>(null);
  const hubRef = useRef<Hub | null>(null);
  if (!hubRef.current) {
    hubRef.current = new Hub(
      () => settingsRef.current,
      (c) => ringRef.current?.buzz(c),
      (e) => {
        const l = historyRef.current;
        const next = l.some((x) => x.id === e.id) ? l.map((x) => (x.id === e.id ? e : x)) : [e, ...l];
        historyRef.current = next;
        setHistory(next);
        if (!e.pending) saveHistory(next);
      },
      () => force((n) => n + 1),
      () => historyRef.current,
    );
  }
  const hub = hubRef.current;

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
      if (s.voiceEngine === 'kokoro' && kokoro.supported()) loadVoice();
      setTimeout(() => checkForUpdate(s.lang), 3000);
    });
    loadHistory().then((h) => {
      historyRef.current = [...historyRef.current, ...h];
      setHistory(historyRef.current);
    });
    stt.prepare((step) => setModel(step)).then(() => setModel('ready')).catch(() => setModel('error'));
    const ring = new Ring((ev) => hubRef.current?.handle(ev), (s, name) => {
      setRingStatus(s);
      if (name) setRingName(name);
    });
    ringRef.current = ring;
    ring.start();
    return () => ring.stop();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    let alive = true;
    const check = async () => {
      if (hub.busy || hub.recording) return;
      const ok = await glasses.ping(settingsRef.current.glassesHost);
      if (alive) setGlassesOk(ok);
    };
    check();
    const id = setInterval(check, 8000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [loaded, settings.glassesHost, hub]);

  const update = (patch: Partial<Settings>) => {
    const s = { ...settingsRef.current, ...patch };
    settingsRef.current = s;
    setSettings(s);
    saveSettings(s);
  };

  const u = UI[settings.lang];
  const back = () => setPage('main');

  let body: React.ReactNode;
  if (page === 'glasses') {
    body = <GlassesPage settings={settings} update={update} ok={glassesOk} onBack={back} onPhoto={setViewer} />;
  } else if (page === 'glove') {
    body = <GlovePage lang={settings.lang} status={ringStatus} name={ringName} buzz={(c) => ringRef.current?.buzz(c)} onBack={back} />;
  } else if (page === 'model') {
    body = <ModelPage settings={settings} update={update} onBack={back} />;
  } else if (page === 'settings') {
    body = (
      <SettingsPage settings={settings} update={update} onBack={back} model={model} voiceState={voiceState} loadVoice={loadVoice}
        onClearHistory={async () => { await clearHistory(historyRef.current); historyRef.current = []; setHistory([]); }} />
    );
  } else {
    body = (
      <MainPage settings={settings} hub={hub} history={history} glassesOk={!!glassesOk}
        gloveOk={ringStatus === 'connected'} gloveSearching={ringStatus === 'scanning'}
        onPage={setPage} onPhoto={setViewer} onToggleInput={() => update({ inputMode: settings.inputMode === 'text' ? 'voice' : 'text' })} />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="light" />
      {settings.keepAwake && <KeepAwake />}
      <Backdrop />
      {body}
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={st.viewer} onPress={() => setViewer(null)}>
          {viewer && <Image source={{ uri: viewer }} style={{ width: '100%', height: '80%' }} resizeMode="contain" />}
        </Pressable>
      </Modal>
    </View>
  );

}

/* ------------------------------------------------------------------ backdrop */

function Backdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['#151a45', '#090d1f', C.bg]} locations={[0, 0.35, 0.7]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(139,92,255,0.28)', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 0.45 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['transparent', 'rgba(34,228,255,0.10)']} start={{ x: 0.2, y: 0.55 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {Array.from({ length: 14 }).map((_, i) => (
        <View key={i} style={[st.gridLine, { top: 60 + i * 64 }]} />
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ main */

function MainPage(p: {
  settings: Settings; hub: Hub; history: Entry[]; glassesOk: boolean; gloveOk: boolean; gloveSearching: boolean;
  onPage: (pg: Page) => void; onPhoto: (u: string) => void; onToggleInput: () => void;
}) {
  const { settings, hub } = p;
  const u = UI[settings.lang];
  const scroll = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState('');
  const items = [...p.history.slice(0, 80)].reverse();
  const textMode = settings.inputMode === 'text';
  const edges = useEdges();

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* header */}
      <View style={[st.header, { paddingTop: edges.top }]}>
        <Pressable style={st.chip} onPress={() => p.onPage('model')}>
          <Icon name="robot-outline" size={16} color={C.cyan} />
          <Text style={st.chipText} numberOfLines={1}>{activeAI(settings).model || u.aiModel}</Text>
          <Icon name="chevron-down" size={16} color={C.dim} />
        </Pressable>
        <Pressable style={st.iconBtn} onPress={() => p.onPage('settings')}>
          <Icon name="cog-outline" size={20} color={C.text} />
          <Text style={st.iconBtnText}>{u.settings}</Text>
        </Pressable>
      </View>

      {/* conversation */}
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 24, flexGrow: 1 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {items.length === 0 ? (
          <View style={st.empty}>
            <Text style={st.emptyTitle}>{u.emptyTitle}</Text>
            <View style={st.emptyLine} />
            <Text style={st.emptySub}>{u.emptySub}</Text>
          </View>
        ) : (
          items.map((e) => <Turn key={e.id} e={e} lang={settings.lang} onPhoto={p.onPhoto} />)
        )}
      </ScrollView>

      {/* controls */}
      {textMode ? (
        <View style={st.textRow}>
          <TextInput style={st.textInput} placeholder={u.typeHere} placeholderTextColor={C.faint} value={text}
            onChangeText={setText} returnKeyType="send"
            onSubmitEditing={() => { if (text.trim()) { hub.handle('ASK', text.trim()); setText(''); } }} />
          <Pressable onPress={() => { if (text.trim()) { hub.handle('ASK', text.trim()); setText(''); } }}>
            <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.sendBtn}>
              <Icon name="arrow-up" size={22} color="#fff" />
            </LinearGradient>
          </Pressable>
        </View>
      ) : (
        <View style={st.controls}>
          <SideButton icon="camera-iris" label={u.photoAsk} onPress={() => hub.handle('TAP')} disabled={hub.busy} />
          <MicButton recording={hub.recording} busy={hub.busy && !hub.recording} label={hub.recording ? u.release : hub.busy ? u.thinking : u.hold}
            onIn={() => hub.handle('HOLD')} onOut={() => hub.handle('RELEASE')} />
          <SideButton icon="bookmark-plus-outline" label={u.remember} onPress={() => hub.handle('DOUBLE')} disabled={hub.busy} />
        </View>
      )}

      {/* bottom bar */}
      <View style={[st.bottomBar, { paddingBottom: edges.bottom }]}>
        <DevicePill icon="glasses" label={u.glasses} ok={p.glassesOk} onPress={() => p.onPage('glasses')} />
        <DevicePill icon="hand-back-right-outline" label={u.glove} ok={p.gloveOk} searching={p.gloveSearching} onPress={() => p.onPage('glove')} />
        <View style={{ flex: 1 }} />
        <Pressable style={st.modeBtn} onPress={p.onToggleInput}>
          <Icon name={textMode ? 'microphone' : 'keyboard-outline'} size={22} color={C.cyan} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Turn({ e, lang, onPhoto }: { e: Entry; lang: Lang; onPhoto: (u: string) => void }) {
  const u = UI[lang];
  const t = STRINGS[lang];
  const q = e.heard || e.question;
  return (
    <View style={{ marginBottom: 22 }}>
      <Text style={st.stamp}>{e.time.slice(5, 16)} · {(t[`kind_${e.kind}` as keyof typeof t] as string) ?? ''}</Text>
      {e.photo ? (
        <Pressable style={st.photoWrap} onPress={() => onPhoto(e.photo!)}>
          <Image source={{ uri: e.photo }} style={st.photo} />
          <View style={st.photoCornerTL} /><View style={st.photoCornerBR} />
        </Pressable>
      ) : e.pending && e.kind !== 'memory' && e.kind !== 'voice' ? (
        <View style={[st.photoWrap, st.photoWait]}><ActivityIndicator color={C.cyan} /></View>
      ) : null}
      {!!q && (
        <LinearGradient colors={['rgba(34,228,255,0.9)', 'rgba(139,92,255,0.9)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.qBubble}>
          {!!e.heard && <Icon name="microphone" size={13} color="rgba(255,255,255,0.75)" style={{ marginBottom: 2 }} />}
          <Text style={st.qText}>{q}</Text>
        </LinearGradient>
      )}
      {(!!e.answer || (e.pending && !e.error)) && (
        <View style={st.aBubble}>
          <View style={st.aGlow} />
          <Text style={st.aLabel}>AI</Text>
          {e.answer ? <Text style={st.aText}>{e.answer}</Text> : <Dots />}
        </View>
      )}
      {!!e.error && (
        <View style={st.errBubble}>
          <Icon name="alert-circle-outline" size={16} color={C.red} />
          <Text style={st.errText}>{e.error}</Text>
        </View>
      )}
      {!!e.timing && <Text style={st.timing}>⏱ {e.timing}</Text>}

    </View>
  );
}

function Dots() {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={{ flexDirection: 'row', gap: 6, paddingVertical: 6 }}>
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} style={[st.dot, {
          opacity: a.interpolate({ inputRange: [0, (i + 1) / 4, (i + 2) / 4, 1], outputRange: [0.2, 1, 0.2, 0.2], extrapolate: 'clamp' }),
        }]} />
      ))}
    </View>
  );
}

function MicButton(p: { recording: boolean; busy: boolean; label: string; onIn: () => void; onOut: () => void }) {
  const pulse = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: p.recording ? 1100 : 2600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    pulse.setValue(0);
    loop.start();
    return () => loop.stop();
  }, [p.recording, pulse]);
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    if (p.busy) loop.start();
    return () => loop.stop();
  }, [p.busy, spin]);
  const ring = (delay: number) => {
    const v = Animated.modulo(Animated.add(pulse, delay), 1);
    return {
      transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, p.recording ? 1.9 : 1.5] }) }],
      opacity: v.interpolate({ inputRange: [0, 1], outputRange: [p.recording ? 0.55 : 0.3, 0] }),
    };
  };
  const colors = p.recording ? ([C.pink, C.violet] as const) : GRAD;
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={st.micOuter}>
        <Animated.View style={[st.micRing, { borderColor: p.recording ? C.pink : C.cyan }, ring(0)]} />
        <Animated.View style={[st.micRing, { borderColor: p.recording ? C.pink : C.violet }, ring(0.5)]} />
        {p.busy && (
          <Animated.View style={[st.spinRing, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} />
        )}
        <Pressable onPressIn={p.onIn} onPressOut={p.onOut} style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
          <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.mic, { shadowColor: p.recording ? C.pink : C.cyan }]}>
            <View style={st.micInner}>
              <Icon name={p.recording ? 'waveform' : 'microphone'} size={40} color="#fff" />
            </View>
          </LinearGradient>
        </Pressable>
      </View>
      <Text style={[st.micLabel, p.recording && { color: C.pink }]}>{p.label}</Text>
    </View>
  );
}

function SideButton(p: { icon: React.ComponentProps<typeof Icon>['name']; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={p.onPress} disabled={p.disabled} style={[{ alignItems: 'center', width: 76 }, p.disabled && { opacity: 0.4 }]}>
      <View style={st.side}><Icon name={p.icon} size={24} color={C.text} /></View>
      <Text style={st.sideLabel}>{p.label}</Text>
    </Pressable>
  );
}

function DevicePill(p: { icon: React.ComponentProps<typeof Icon>['name']; label: string; ok: boolean; searching?: boolean; onPress: () => void }) {
  const col = p.ok ? C.green : p.searching ? C.amber : C.red;
  return (
    <Pressable style={[st.pill, { borderColor: p.ok ? 'rgba(44,255,160,0.35)' : 'rgba(255,77,106,0.3)' }]} onPress={p.onPress}>
      <Icon name={p.icon} size={18} color={C.text} />
      <Text style={st.pillText}>{p.label}</Text>
      <View style={[st.statusDot, { backgroundColor: col, shadowColor: col }]} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ shared page bits */

function PageShell({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  const edges = useEdges();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[st.header, { paddingTop: edges.top }]}>
        <Pressable style={st.iconBtn} onPress={onBack}><Icon name="chevron-left" size={22} color={C.text} /></Pressable>
        <Text style={st.pageTitle}>{title}</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 + edges.bottom, gap: 14 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Card({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <View style={st.card}>
      {!!label && <Text style={st.cardLabel}>{label}</Text>}
      {children}
    </View>
  );
}

function GradButton({ icon, label, onPress, busy }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={busy}>
      <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={st.gradBtn}>
        {busy ? <ActivityIndicator color="#fff" /> : <Icon name={icon} size={18} color="#fff" />}
        <Text style={st.gradBtnText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

function Option({ title, desc, on, onPress, right }: { title: string; desc?: string; on: boolean; onPress: () => void; right?: React.ReactNode }) {
  return (
    <Pressable style={[st.option, on && st.optionOn]} onPress={onPress}>
      <View style={[st.radio, on && st.radioOn]}>{on && <View style={st.radioDot} />}</View>
      <View style={{ flex: 1 }}>
        <Text style={st.optTitle}>{title}</Text>
        {!!desc && <Text style={st.optDesc}>{desc}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

function StatusHero({ icon, ok, searching, title, sub }: { icon: React.ComponentProps<typeof Icon>['name']; ok: boolean; searching?: boolean; title: string; sub: string }) {
  const col = ok ? C.green : searching ? C.amber : C.red;
  return (
    <View style={st.hero}>
      <View style={[st.heroIcon, { borderColor: col, shadowColor: col }]}>
        <Icon name={icon} size={44} color={C.text} />
      </View>
      <Text style={[st.heroTitle, { color: col }]}>{title}</Text>
      <Text style={st.heroSub}>{sub}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ glasses */

function GlassesPage({ settings, update, ok, onBack, onPhoto }: {
  settings: Settings; update: (p: Partial<Settings>) => void; ok: boolean | null; onBack: () => void; onPhoto: (u: string) => void;
}) {
  const u = UI[settings.lang];
  const t = STRINGS[settings.lang];
  const [finding, setFinding] = useState(false);
  const [msg, setMsg] = useState('');
  const [testing, setTesting] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [shotInfo, setShotInfo] = useState('');
  const [info, setInfo] = useState<glasses.GlassesStatus | null>(null);
  const [rec, setRec] = useState(false);
  const [recBusy, setRecBusy] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [recMsg, setRecMsg] = useState(u.gMicMax);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const recRef = useRef(false);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      const s = await glasses.status(settings.glassesHost);
      if (alive) setInfo(s);
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { alive = false; clearInterval(id); if (tick.current) clearInterval(tick.current); };
  }, [settings.glassesHost]);

  const find = async () => {
    setFinding(true);
    setMsg(t.finding);
    const h = await glasses.findGlasses(settings.glassesHost);
    setFinding(false);
    if (h) { update({ glassesHost: h }); setMsg(t.foundAt + h); } else setMsg(t.notFoundGlasses);
  };
  const test = async () => {
    setTesting(true);
    const t0 = Date.now();
    try {
      const { bytes, b64 } = await glasses.capture(settings.glassesHost);
      setPhoto('data:image/jpeg;base64,' + b64);
      setShotInfo(`${(bytes.length / 1024).toFixed(0)} KB · ${Date.now() - t0} ms`);
      setMsg('');
    } catch (e: any) {
      setShotInfo('');
      setMsg('❌ ' + (e?.message ?? e));
    }
    setTesting(false);
  };
  const stopRec = async () => {
    recRef.current = false;
    setRec(false);
    if (tick.current) clearInterval(tick.current);
    setRecBusy(true);
    setRecMsg('…');
    try {
      const wav = await glasses.audioStop(settings.glassesHost);
      const sec = Math.max(0, (wav.length - 44) / 32000);
      setRecMsg(`${u.gMicGot} ${sec.toFixed(1)} ${u.gSec}`);
      setRecBusy(false);
      await playFile(await writeTemp('mic_test.wav', wav));
    } catch {
      setRecMsg(u.gMicPlayFail);
    }
    setRecBusy(false);
  };
  const toggleRec = async () => {
    if (recRef.current) return stopRec();
    setRecBusy(true);
    try {
      stopSpeaking();
      await glasses.audioStart(settings.glassesHost);
      recRef.current = true;
      setRec(true);
      setRecMsg(u.gMicRec);
      const t0 = Date.now();
      setRecSec(0);
      tick.current = setInterval(() => {
        const sec = (Date.now() - t0) / 1000;
        setRecSec(sec);
        if (sec >= 30 && recRef.current) stopRec();
      }, 100);
    } catch {
      setRecMsg(u.gMicFail);
    }
    setRecBusy(false);
  };

  const rssi = info?.rssi ?? 0;
  const stat = (label: string, value: React.ReactNode, good?: boolean) => (
    <View style={st.stat} key={label}>
      <Text style={st.statLabel}>{label}</Text>
      <Text style={[st.statValue, good === true && { color: C.green }, good === false && { color: C.red }]}>{value}</Text>
    </View>
  );
  return (
    <PageShell title={u.gTitle} onBack={onBack}>
      <StatusHero icon="glasses" ok={!!ok} searching={ok === null} title={ok ? u.online : u.offline} sub={settings.glassesHost} />
      <Card label={u.gAddr}>
        <TextInput style={st.input} value={settings.glassesHost} onChangeText={(v) => update({ glassesHost: v.trim() })}
          autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholderTextColor={C.faint} placeholder="10.41.197.234" />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <View style={{ flex: 1 }}><GradButton icon="radar" label={u.gFind} onPress={find} busy={finding} /></View>
          <View style={{ flex: 1 }}><GradButton icon="camera-iris" label={u.gTest} onPress={test} busy={testing} /></View>
        </View>
        {!!msg && <Text style={st.help}>{msg}</Text>}
        {photo && (
          <Pressable onPress={() => onPhoto(photo)} style={{ marginTop: 12 }}>
            <Image source={{ uri: photo }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14 }} />
          </Pressable>
        )}
        {!!shotInfo && <Text style={st.timing}>{shotInfo}</Text>}
      </Card>

      <Card label={u.gMic}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1 }}>
            <GradButton icon={rec ? 'stop-circle-outline' : 'microphone'} label={rec ? u.gMicStop : u.gMicStart} onPress={toggleRec} busy={recBusy} />
          </View>
          <View style={[st.recDot, rec && { backgroundColor: C.red, ...glow(C.red, 8) }]} />
          <Text style={st.recTimer}>{recSec.toFixed(1)}s</Text>
        </View>
        <Text style={st.help}>{recMsg}</Text>
      </Card>

      <Card label={u.gInfo}>
        {!info ? <Text style={st.help}>{u.gNoInfo}</Text> : (
          <View style={st.statGrid}>
            {stat(u.gIp, info.ip)}
            {stat(u.gRssi, `${rssi} dBm · ${rssi > -60 ? u.gGood : rssi > -75 ? u.gOk : u.gWeak}`, rssi > -75)}
            {stat(u.gUp, `${Math.floor(info.uptime_s / 60)} ${u.gMin} ${info.uptime_s % 60} ${u.gSec}`)}
            {stat(u.gCaps, String(info.captures))}
            {stat(u.gMicS, info.mic ? u.gOn : u.gNa, info.mic)}
            {stat('PSRAM', info.psram ? u.gPsOn : u.gPsOff, info.psram)}
          </View>
        )}
      </Card>
      <Card><Text style={st.help}>{u.gHelp}</Text></Card>
    </PageShell>
  );
}

/* ------------------------------------------------------------------ glove */

function GlovePage({ lang, status, name, buzz, onBack }: {
  lang: Lang; status: RingStatus; name: string; buzz: (c: '1' | '2' | 'err') => void; onBack: () => void;
}) {
  const u = UI[lang];
  const t = STRINGS[lang];
  const ok = status === 'connected';
  const text = ok ? u.online : status === 'btOff' ? t.btOff : status === 'btDenied' ? t.btDenied : u.searching;
  return (
    <PageShell title={u.vTitle} onBack={onBack}>
      <StatusHero icon="hand-back-right-outline" ok={ok} searching={status === 'scanning'} title={text} sub={name || 'AI-Ring'} />
      <Card label={u.vTest}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><GradButton icon="vibrate" label="× 1" onPress={() => buzz('1')} /></View>
          <View style={{ flex: 1 }}><GradButton icon="vibrate" label="× 2" onPress={() => buzz('2')} /></View>
          <View style={{ flex: 1 }}><GradButton icon="vibrate" label="× 3" onPress={() => buzz('err')} /></View>
        </View>
      </Card>
      <Card><Text style={st.help}>{u.vHelp}</Text></Card>
    </PageShell>
  );
}

/* ------------------------------------------------------------------ model */

function ModelPage({ settings, update, onBack }: { settings: Settings; update: (p: Partial<Settings>) => void; onBack: () => void }) {
  const u = UI[settings.lang];
  const zh = settings.lang === 'zh';
  const p = providerById(settings.provider);
  const cur = activeAI(settings);
  const typed = settings.models[p.id] ?? '';
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState('');
  useEffect(() => setResult(''), [settings.provider]);
  const setModel = (m: string) => update({ models: { ...settings.models, [p.id]: m } });
  const test = async () => {
    setTesting(true);
    setResult('');
    try {
      setResult('✅ ' + u.mTestOk + (await ai.testConnection(settings)));
    } catch (e: any) {
      setResult('❌ ' + String(e?.message ?? e));
    }
    setTesting(false);
  };
  return (
    <PageShell title={u.mTitle} onBack={onBack}>
      <Card label={u.mService}>
        {PROVIDERS.map((x) => {
          const hasKey = !!settings.keys[x.id]?.trim();
          const m = settings.models[x.id] || x.models[0] || '';
          return (
            <Option key={x.id} title={zh ? x.name : x.nameEn} on={settings.provider === x.id}
              desc={[m, hasKey ? u.mKeySet : u.mKeyNone].filter(Boolean).join(' · ')}
              onPress={() => update({ provider: x.id })}
              right={hasKey ? <Icon name="key-variant" size={18} color={C.green} /> : undefined} />
          );
        })}
      </Card>

      <Card label={`${zh ? p.name : p.nameEn} · ${u.mUsing}`}>
        <Text style={st.cardLabel}>{u.mUrl}</Text>
        {p.id === 'custom' ? (
          <TextInput style={st.input} value={settings.customBaseUrl} onChangeText={(v) => update({ customBaseUrl: v.trim() })}
            placeholder="https://.../v1" placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        ) : (
          <Text style={[st.optDesc, { fontFamily: MONO }]}>{p.kind === 'anthropic' ? p.baseUrl + '/v1/messages' : p.baseUrl}</Text>
        )}

        <Text style={[st.cardLabel, { marginTop: 12 }]}>{u.mModel}</Text>
        {p.models.length > 0 && (
          <View style={st.seg}>
            {p.models.map((m) => (
              <Pressable key={m} style={[st.segItem, cur.model === m && st.segOn]} onPress={() => setModel(m)}>
                <Text style={[st.segText, cur.model === m && st.segTextOn]}>{m}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <TextInput style={[st.input, { marginTop: 8 }, !!typed && !p.models.includes(typed) && { borderColor: C.cyan }]}
          value={p.models.includes(typed) ? '' : typed} onChangeText={(v) => setModel(v.trim())}
          placeholder={p.models[0] ?? 'model-name'} placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} />
        <Text style={st.help}>{u.mModelHint}{settings.lang === 'zh' ? '。' : '. '}{u.mVision}</Text>

        <Text style={[st.cardLabel, { marginTop: 12 }]}>{u.mKeyFor}</Text>
        <TextInput style={st.input} value={settings.keys[p.id] ?? ''} secureTextEntry
          onChangeText={(v) => update({ keys: { ...settings.keys, [p.id]: v.trim() } })}
          placeholder={p.keyHint} placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} />
        <Text style={st.help}>{u.mKeyWhere}{p.keyUrl || '—'}</Text>

        <View style={{ marginTop: 8 }}><GradButton icon="lan-connect" label={u.mTest} onPress={test} busy={testing} /></View>
        {!!result && <Text style={st.help}>{result}</Text>}
      </Card>
    </PageShell>
  );
}

/* ------------------------------------------------------------------ settings */

function SettingsPage({ settings, update, onBack, model, voiceState, loadVoice, onClearHistory }: {
  settings: Settings; update: (p: Partial<Settings>) => void; onBack: () => void; model: ModelState;
  voiceState: 'idle' | 'loading' | 'ready' | 'error'; loadVoice: () => void; onClearHistory: () => void;
}) {
  const u = UI[settings.lang];
  const t = STRINGS[settings.lang];
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [facts, setFacts] = useState<Fact[]>([]);
  const [promptDraft, setPromptDraft] = useState(promptText(settings));
  useEffect(() => { voicesFor(settings.lang).then(setVoices); }, [settings.lang]);
  useEffect(() => { loadMemories().then(setMemories); loadFacts().then(setFacts); }, []);
  const voiceKey = settings.lang === 'zh' ? 'voiceZh' : 'voiceEn';
  const cur = settings[voiceKey];
  const pickSystem = (id: string) => {
    update({ [voiceKey]: id } as Partial<Settings>);
    stopSpeaking();
    say(t.testSpeech, { ...settings, voiceEngine: 'system' }, { lang: settings.lang, voiceId: id });
  };
  const pickKokoro = (lang: Lang, sid: number) => {
    update(lang === 'zh' ? { kokoroZh: sid } : { kokoroEn: sid });
    stopSpeaking();
    say(lang === 'zh' ? '你好，我是你的眼镜助理。' : 'Hello, I am your glasses assistant.', { ...settings, voiceEngine: 'kokoro' }, { lang, sid });
  };
  const setEngine = (e: Settings['voiceEngine']) => {
    update({ voiceEngine: e });
    if (e === 'kokoro' && kokoro.supported()) loadVoice();
  };
  const savePrompt = (v: string) => {
    setPromptDraft(v);
    update({ aiPrompt: v.trim() === DEFAULT_PROMPT.trim() ? '' : v });
  };
  const pitch = (sid: number) => ({ 3: u.kHigh, 50: u.kHigh, 10: u.kMid, 30: u.kMid, 57: u.kLow, 59: u.kMid, 70: u.kMid, 90: u.kMid, 58: u.kLow, 60: u.kLow } as Record<number, string>)[sid] ?? '';
  const liveOk = live.available();
  const kokoroOk = kokoro.supported();
  return (
    <PageShell title={u.settings} onBack={onBack}>
      <Card label={u.sLang}>
        <View style={st.seg}>
          {(['zh', 'en'] as Lang[]).map((l) => (
            <Pressable key={l} style={[st.segItem, settings.lang === l && st.segOn]} onPress={() => update({ lang: l })}>
              <Text style={[st.segText, settings.lang === l && st.segTextOn]}>{l === 'zh' ? '简体中文' : 'English'}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card label={u.sPrompt + (settings.aiPrompt ? ` · ${u.sPromptCustom}` : '')}>
        <Text style={st.optDesc}>{u.sPromptD}</Text>
        <TextInput style={[st.input, st.promptInput]} value={promptDraft} onChangeText={savePrompt} multiline
          placeholderTextColor={C.faint} autoCorrect={false} />
        {!!settings.aiPrompt && (
          <Pressable onPress={() => savePrompt(DEFAULT_PROMPT)}><Text style={[st.link, { marginTop: 6 }]}>{u.sPromptReset}</Text></Pressable>
        )}
      </Card>

      <Card label={`${u.sMemAI} (${facts.length})`}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={[st.optDesc, { flex: 1 }]}>{u.sMemAID}</Text>
          <Switch value={settings.aiMemory} onValueChange={(v) => update({ aiMemory: v })}
            trackColor={{ true: C.violet, false: C.faint }} thumbColor="#fff" />
        </View>
        {facts.length === 0 && <Text style={st.help}>{u.sNoFacts}</Text>}
        {[...facts].reverse().map((f) => (
          <View key={f.id} style={st.factRow}>
            <View style={{ flex: 1 }}>
              <Text style={st.optTitle}>{f.text}</Text>
              <Text style={st.timing}>{f.time}</Text>
            </View>
            <Pressable hitSlop={10} onPress={async () => { await deleteFact(f.id); setFacts(await loadFacts()); }}>
              <Icon name="close-circle-outline" size={22} color={C.dim} />
            </Pressable>
          </View>
        ))}
        {facts.length > 0 && (
          <Pressable onPress={async () => { await clearFacts(); setFacts([]); }}>
            <Text style={[st.link, { marginTop: 10 }]}>{u.sDelAll}</Text>
          </Pressable>
        )}
      </Card>

      <Card label={u.sEngine}>
        <Option title={u.eKokoro} on={settings.voiceEngine === 'kokoro'} onPress={() => setEngine('kokoro')}
          desc={!kokoroOk ? u.eKokoroIos : settings.voiceEngine !== 'kokoro' ? u.eKokoroD
            : voiceState === 'loading' ? u.kLoading : voiceState === 'error' ? u.kError + kokoro.lastError : voiceState === 'ready' ? `${u.kReady} · ${u.eKokoroD}` : u.eKokoroD} />
        <Option title={u.eCloud} on={settings.voiceEngine === 'cloud'} onPress={() => setEngine('cloud')}
          desc={settings.voiceEngine === 'cloud' && !cloud.configured(settings) ? u.eCloudNoKey : u.eCloudD} />
        <Option title={u.eSystem} desc={u.eSystemD} on={settings.voiceEngine === 'system'} onPress={() => setEngine('system')} />
        <Text style={st.help}>{u.autoLang}</Text>
      </Card>

      {settings.voiceEngine === 'kokoro' && kokoroOk && (
        <Card label={u.kZh}>
          {kokoro.VOICES.zh.map((v, i) => (
            <Option key={v.sid} title={`${v.female ? u.kFemale : u.kMale} ${String.fromCharCode(65 + (v.female ? i : i - 4))}`}
              desc={pitch(v.sid)} on={settings.kokoroZh === v.sid} onPress={() => pickKokoro('zh', v.sid)}
              right={<Icon name="play-circle-outline" size={24} color={C.cyan} />} />
          ))}
          <Text style={[st.cardLabel, { marginTop: 12 }]}>{u.kEn}</Text>
          {kokoro.VOICES.en.map((v, i) => (
            <Option key={v.sid} title={`${v.accent === 'gb' ? u.kGb : u.kUs} ${u.kFemale} ${['Maple', 'Sol', 'Vale'][i]}`}
              on={settings.kokoroEn === v.sid} onPress={() => pickKokoro('en', v.sid)}
              right={<Icon name="play-circle-outline" size={24} color={C.cyan} />} />
          ))}
        </Card>
      )}

      {settings.voiceEngine === 'cloud' && (
        <Card label={u.eCloud}>
          {([['cloudTtsUrl', u.cUrl, 'https://api.openai.com/v1'], ['cloudTtsModel', u.cModel, 'gpt-4o-mini-tts'],
            ['cloudTtsVoice', u.cVoice, 'alloy'], ['cloudTtsKey', u.cKey, 'sk-...']] as const).map(([k, label, ph]) => (
            <View key={k}>
              <Text style={st.cardLabel}>{label}</Text>
              <TextInput style={st.input} value={settings[k]} onChangeText={(v) => update({ [k]: v.trim() } as Partial<Settings>)}
                placeholder={ph} placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} secureTextEntry={k === 'cloudTtsKey'} />
            </View>
          ))}
        </Card>
      )}

      {(settings.voiceEngine === 'system' || !kokoroOk) && (
        <Card label={u.sVoice}>
          <Option title={u.sVoiceAuto} desc={voices[0] ? `${voices[0].label} · ${voices[0].desc}` : ''} on={!cur} onPress={() => pickSystem('')} />
          {voices.length === 0 && <Text style={st.help}>{t.noVoices}</Text>}
          {voices.map((v) => (
            <Option key={v.id} title={v.label} desc={v.desc} on={cur === v.id} onPress={() => pickSystem(v.id)}
              right={<Icon name="play-circle-outline" size={24} color={C.cyan} />} />
          ))}
          <Text style={st.help}>{u.sVoiceHelp}</Text>
        </Card>
      )}

      <Card label={u.sRate}>
        <View style={st.seg}>
          {[0.8, 1.0, 1.2, 1.5].map((r) => (
            <Pressable key={r} style={[st.segItem, settings.speechRate === r && st.segOn]} onPress={() => update({ speechRate: r })}>
              <Text style={[st.segText, settings.speechRate === r && st.segTextOn]}>{r.toFixed(1)}×</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card label={u.sMic}>
        <Option title={u.sMicPhone} desc={liveOk ? u.sMicPhoneD : t.liveMissing} on={settings.micSource === 'phone'}
          onPress={() => { update({ micSource: 'phone' }); live.ensurePermission(); }} />
        <Option title={u.sMicGlasses} desc={`${u.sMicGlassesD} · ${{ copying: t.modelCopying, loading: t.modelLoading, ready: t.modelReady, error: t.modelError }[model]}`}
          on={settings.micSource === 'glasses'} onPress={() => update({ micSource: 'glasses' })} />
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={st.optTitle}>{u.sAwake}</Text>
            <Text style={st.optDesc}>{u.sAwakeD}</Text>
          </View>
          <Switch value={settings.keepAwake} onValueChange={(v) => update({ keepAwake: v })}
            trackColor={{ true: C.violet, false: C.faint }} thumbColor="#fff" />
        </View>
      </Card>

      <Card label={`${u.sMemories} (${memories.length})`}>
        {memories.length === 0 && <Text style={st.help}>{u.sNoMem}</Text>}
        {[...memories].reverse().slice(0, 30).map((m, i) => (
          <View key={i} style={{ paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.panelBorder }}>
            <Text style={st.timing}>{m.time}</Text>
            <Text style={st.optDesc}>{m.description}</Text>
          </View>
        ))}
        {memories.length > 0 && (
          <Pressable onPress={async () => { await clearMemories(); setMemories([]); }}>
            <Text style={[st.link, { marginTop: 10 }]}>{u.sDelAll}</Text>
          </Pressable>
        )}
      </Card>

      <Card label={u.sHistory}>
        <Pressable onPress={() => Alert.alert(t.confirmClear, '', [
          { text: t.cancel, style: 'cancel' },
          { text: t.del, style: 'destructive', onPress: onClearHistory },
        ])}>
          <Text style={[st.link, { color: C.red }]}>{u.sClearHistory}</Text>
        </Pressable>
      </Card>

      <GradButton icon="update" label={`${u.sUpdate} · ${u.sVersion} ${BUILD}`} onPress={() => checkForUpdate(settings.lang, true)} />
    </PageShell>
  );
}

/* ------------------------------------------------------------------ styles */

const glow = (color: string, r = 16) => ({
  shadowColor: color, shadowOpacity: 0.8, shadowRadius: r, shadowOffset: { width: 0, height: 0 }, elevation: 12,
});

const st = StyleSheet.create({
  gridLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(120,180,255,0.05)' },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: Platform.OS === 'android' ? 44 : 58, paddingBottom: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: C.panel, borderWidth: 1, borderColor: C.panelBorder, maxWidth: 220 },
  chipText: { color: C.text, fontFamily: MONO, fontSize: 13, letterSpacing: 0.5, flexShrink: 1 },
  iconBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 44, height: 40, paddingHorizontal: 10, borderRadius: 20, backgroundColor: C.panel, borderWidth: 1, borderColor: C.panelBorder, justifyContent: 'center' },
  iconBtnText: { color: C.text, fontSize: 14 },
  pageTitle: { color: C.text, fontSize: 18, fontWeight: '700', letterSpacing: 2 },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 80 },
  emptyTitle: { color: C.cyan, fontFamily: MONO, fontSize: 34, fontWeight: '700', letterSpacing: 10, textShadowColor: C.cyan, textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } },
  emptyLine: { width: 120, height: 2, backgroundColor: C.violet, marginVertical: 18, ...glow(C.violet, 10) },
  emptySub: { color: C.dim, fontSize: 15, textAlign: 'center', lineHeight: 24 },

  stamp: { color: C.faint, fontFamily: MONO, fontSize: 11, textAlign: 'center', marginBottom: 10, letterSpacing: 1 },
  photoWrap: { alignSelf: 'flex-end', width: '66%', aspectRatio: 4 / 3, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(34,228,255,0.5)', marginBottom: 8, backgroundColor: C.bg2 },
  photo: { width: '100%', height: '100%' },
  photoWait: { alignItems: 'center', justifyContent: 'center' },
  photoCornerTL: { position: 'absolute', top: 8, left: 8, width: 16, height: 16, borderTopWidth: 2, borderLeftWidth: 2, borderColor: C.cyan },
  photoCornerBR: { position: 'absolute', bottom: 8, right: 8, width: 16, height: 16, borderBottomWidth: 2, borderRightWidth: 2, borderColor: C.cyan },
  qBubble: { alignSelf: 'flex-end', maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderBottomRightRadius: 4, marginBottom: 10 },
  qText: { color: '#fff', fontSize: 16, lineHeight: 22, fontWeight: '500' },
  aBubble: { alignSelf: 'flex-start', maxWidth: '86%', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18, borderBottomLeftRadius: 4, backgroundColor: 'rgba(16,24,46,0.92)', borderWidth: 1, borderColor: 'rgba(34,228,255,0.35)', overflow: 'hidden' },
  aGlow: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: C.cyan },
  aLabel: { color: C.cyan, fontFamily: MONO, fontSize: 10, letterSpacing: 2, marginBottom: 4 },
  aText: { color: C.text, fontSize: 16, lineHeight: 24 },
  errBubble: { alignSelf: 'flex-start', maxWidth: '86%', flexDirection: 'row', gap: 8, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,77,106,0.1)', borderWidth: 1, borderColor: 'rgba(255,77,106,0.35)', marginTop: 6 },
  errText: { color: '#FFB3C0', fontSize: 14, flexShrink: 1 },
  timing: { color: C.faint, fontFamily: MONO, fontSize: 11, marginTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.cyan },

  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 6, paddingBottom: 4 },
  micOuter: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
  micRing: { position: 'absolute', width: 104, height: 104, borderRadius: 52, borderWidth: 2 },
  spinRing: { position: 'absolute', width: 124, height: 124, borderRadius: 62, borderWidth: 3, borderColor: 'transparent', borderTopColor: C.cyan, borderRightColor: C.violet },
  mic: { width: 104, height: 104, borderRadius: 52, padding: 3, shadowOpacity: 0.9, shadowRadius: 24, shadowOffset: { width: 0, height: 0 }, elevation: 18 },
  micInner: { flex: 1, borderRadius: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  micLabel: { color: C.dim, fontSize: 13, letterSpacing: 2, marginTop: -6 },
  side: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel, borderWidth: 1, borderColor: C.panelBorder },
  sideLabel: { color: C.dim, fontSize: 11, marginTop: 6 },

  textRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  textInput: { flex: 1, color: C.text, fontSize: 16, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, backgroundColor: C.panel, borderWidth: 1, borderColor: 'rgba(34,228,255,0.4)' },
  sendBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },

  bottomBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 30 : 16, borderTopWidth: 1, borderColor: C.panelBorder, backgroundColor: 'rgba(5,7,13,0.85)' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 22, backgroundColor: C.panel, borderWidth: 1 },
  pillText: { color: C.text, fontSize: 14, fontWeight: '600' },
  statusDot: { width: 9, height: 9, borderRadius: 5, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  modeBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(34,228,255,0.45)', backgroundColor: 'rgba(34,228,255,0.08)' },

  card: { padding: 16, borderRadius: 18, backgroundColor: 'rgba(14,20,38,0.85)', borderWidth: 1, borderColor: C.panelBorder, gap: 8 },
  cardLabel: { color: C.cyan, fontFamily: MONO, fontSize: 11, letterSpacing: 2, marginBottom: 4 },
  input: { color: C.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: C.panelBorder },
  help: { color: C.dim, fontSize: 13, lineHeight: 21, marginTop: 6 },
  link: { color: C.cyan, fontSize: 14 },
  gradBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 14 },
  gradBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: 'transparent' },
  optionOn: { borderColor: 'rgba(34,228,255,0.5)', backgroundColor: 'rgba(34,228,255,0.07)' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.cyan },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.cyan },
  optTitle: { color: C.text, fontSize: 15, fontWeight: '600' },
  optDesc: { color: C.dim, fontSize: 13, marginTop: 2, lineHeight: 19 },

  seg: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segItem: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: C.panelBorder },
  segOn: { borderColor: C.cyan, backgroundColor: 'rgba(34,228,255,0.12)' },
  segText: { color: C.dim, fontSize: 14 },
  segTextOn: { color: C.text, fontWeight: '700' },

  hero: { alignItems: 'center', paddingVertical: 20 },
  heroIcon: { width: 112, height: 112, borderRadius: 56, borderWidth: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(14,20,38,0.9)', shadowOpacity: 0.9, shadowRadius: 20, shadowOffset: { width: 0, height: 0 }, elevation: 14 },
  heroTitle: { fontSize: 20, fontWeight: '700', marginTop: 16, letterSpacing: 2 },
  heroSub: { color: C.dim, fontFamily: MONO, fontSize: 13, marginTop: 4 },

  stat: { width: '48%', padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: C.panelBorder },
  statLabel: { color: C.dim, fontSize: 12 },
  statValue: { color: C.text, fontSize: 15, fontWeight: '700', marginTop: 3, fontFamily: MONO },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  recDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.faint },
  recTimer: { color: C.text, fontFamily: MONO, fontSize: 22, fontWeight: '700', minWidth: 70 },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.panelBorder },
  promptInput: { minHeight: 220, textAlignVertical: 'top', fontSize: 14, lineHeight: 21 },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center' },
});

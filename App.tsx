import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView,
  StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import * as glasses from './src/glasses';
import { Hub, type LogEntry } from './src/hub';
import { STRINGS, type Lang } from './src/i18n';
import { Ring, type RingStatus } from './src/ring';
import {
  clearMemories, defaultSettings, loadMemories, loadSettings, saveSettings, type Memory, type Settings,
} from './src/settings';
import * as stt from './src/stt';
import { say, voicesFor, type VoiceInfo } from './src/tts';

type ModelState = 'missing' | 'downloading' | 'loading' | 'ready' | 'error';

function KeepAwake() {
  useKeepAwake();
  return null;
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [loaded, setLoaded] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const t = STRINGS[settings.lang];

  const [ringStatus, setRingStatus] = useState<RingStatus>('scanning');
  const [glassesOk, setGlassesOk] = useState<boolean | null>(null);
  const [model, setModel] = useState<ModelState>('missing');
  const [log, setLog] = useState<LogEntry[]>([]);
  const [, force] = useState(0);
  const [page, setPage] = useState<'main' | 'settings'>('main');
  const [text, setText] = useState('');
  const [memText, setMemText] = useState('');

  const ringRef = useRef<Ring | null>(null);
  const hubRef = useRef<Hub | null>(null);
  if (!hubRef.current) {
    hubRef.current = new Hub(
      () => settingsRef.current,
      (c) => ringRef.current?.buzz(c),
      (e) => setLog((l) => [e, ...l].slice(0, 100)),
      () => force((n) => n + 1),
    );
  }
  const hub = hubRef.current;

  // load settings, start ring
  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
    });
    const ring = new Ring((ev) => hubRef.current?.handle(ev), (s) => setRingStatus(s));
    ringRef.current = ring;
    ring.start();
    return () => ring.stop();
  }, []);

  // speech model: load if downloaded
  const prepareModel = useCallback(async (download: boolean) => {
    const m = settingsRef.current.whisperModel;
    try {
      if (!stt.isDownloaded(m)) {
        if (!download) {
          setModel('missing');
          return;
        }
        setModel('downloading');
        await stt.download(m);
      }
      setModel('loading');
      await stt.load(m);
      setModel('ready');
    } catch (e: any) {
      setModel('error');
      hub.log('system', '❌ ' + (e?.message ?? String(e)));
    }
  }, [hub]);

  useEffect(() => {
    if (loaded) prepareModel(false);
  }, [loaded, settings.whisperModel, prepareModel]);

  // check glasses every 10 s while on the main page
  useEffect(() => {
    if (!loaded) return;
    let alive = true;
    const check = async () => {
      if (hub.busy || hub.recording) return;
      const ok = await glasses.ping(settingsRef.current.glassesHost);
      if (alive) setGlassesOk(ok);
    };
    check();
    const id = setInterval(check, 10000);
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

  if (page === 'settings') {
    return <SettingsPage settings={settings} update={update} onBack={() => setPage('main')} />;
  }

  const ringText =
    ringStatus === 'connected' ? t.connected : ringStatus === 'btOff' ? t.btOff : ringStatus === 'btDenied' ? t.btDenied : t.scanning;
  const modelText = { missing: t.modelMissing, downloading: t.modelDownloading, loading: t.modelLoading, ready: t.modelReady, error: t.modelError }[model];

  return (
    <SafeAreaView style={st.root}>
      <StatusBar style="dark" />
      {settings.keepAwake && <KeepAwake />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={st.header}>
          <Text style={st.title}>{t.title}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable style={st.smallBtn} onPress={() => update({ lang: settings.lang === 'zh' ? 'en' : 'zh' })}>
              <Text style={st.smallBtnText}>{settings.lang === 'zh' ? 'EN' : '中'}</Text>
            </Pressable>
            <Pressable style={st.smallBtn} onPress={() => setPage('settings')}>
              <Text style={st.smallBtnText}>⚙︎ {t.settings}</Text>
            </Pressable>
          </View>
        </View>

        <View style={st.card}>
          <Row label={t.ring} value={ringText} ok={ringStatus === 'connected'} />
          <Row label={t.glasses} value={glassesOk === null ? t.checking : glassesOk ? `${t.online} · ${settings.glassesHost}` : `${t.offline} · ${settings.glassesHost}`} ok={!!glassesOk} />
          <Pressable onPress={() => (model === 'missing' || model === 'error') && prepareModel(true)}>
            <Row label={t.speech} value={modelText} ok={model === 'ready'} busy={model === 'downloading' || model === 'loading'} />
          </Pressable>
          <Row label={t.ai} value={settings.apiKey ? `${t.keyOk} · ${settings.aiModel}` : t.keyMissing} ok={!!settings.apiKey} />
        </View>

        <View style={st.btnRow}>
          <Pressable style={[st.bigBtn, hub.busy && st.dim]} onPress={() => hub.handle('TAP')}>
            <Text style={st.bigBtnText}>📷 {t.tap}</Text>
          </Pressable>
          <Pressable style={[st.bigBtn, hub.busy && st.dim]} onPress={() => hub.handle('DOUBLE')}>
            <Text style={st.bigBtnText}>💾 {t.remember}</Text>
          </Pressable>
        </View>
        <Pressable
          style={[st.talkBtn, hub.recording && st.talkActive]}
          onPressIn={() => hub.handle('HOLD')}
          onPressOut={() => hub.handle('RELEASE')}>
          <Text style={st.talkText}>🎙️ {hub.recording ? t.releaseToSend : t.holdToTalk}</Text>
          {hub.busy && !hub.recording && <ActivityIndicator color="#fff" style={{ marginLeft: 8 }} />}
        </Pressable>

        <View style={st.inputRow}>
          <TextInput style={st.input} placeholder={t.typeQuestion} value={text} onChangeText={setText} />
          <Pressable style={st.sendBtn} onPress={() => { if (text.trim()) { hub.handle('ASK', text.trim()); setText(''); } }}>
            <Text style={st.sendText}>{t.send}</Text>
          </Pressable>
        </View>
        <View style={st.inputRow}>
          <TextInput style={st.input} placeholder={t.askMemory} value={memText} onChangeText={setMemText} />
          <Pressable style={st.sendBtn} onPress={() => { if (memText.trim()) { hub.handle('MEMQ', memText.trim()); setMemText(''); } }}>
            <Text style={st.sendText}>{t.send}</Text>
          </Pressable>
        </View>

        <View style={st.logHeader}>
          <Text style={st.section}>{t.log}</Text>
          <Pressable onPress={() => setLog([])}><Text style={st.link}>{t.clear}</Text></Pressable>
        </View>
        <FlatList
          style={{ flex: 1 }}
          data={log}
          keyExtractor={(e) => String(e.id)}
          renderItem={({ item }) => (
            <View style={[st.logItem, item.who === 'assistant' && st.logAssistant, item.who === 'system' && st.logSystem]}>
              <Text style={st.logMeta}>{item.time} · {item.who === 'you' ? t.you : item.who === 'assistant' ? t.assistant : '⚙︎'}</Text>
              <Text style={st.logText}>{item.text}</Text>
            </View>
          )}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Row({ label, value, ok, busy }: { label: string; value: string; ok: boolean; busy?: boolean }) {
  return (
    <View style={st.row}>
      <View style={[st.dot, { backgroundColor: busy ? '#f5a623' : ok ? '#2ecc71' : '#e74c3c' }]} />
      <Text style={st.rowLabel}>{label}</Text>
      <Text style={st.rowValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

function SettingsPage({ settings, update, onBack }: { settings: Settings; update: (p: Partial<Settings>) => void; onBack: () => void }) {
  const t = STRINGS[settings.lang];
  const [finding, setFinding] = useState(false);
  const [findMsg, setFindMsg] = useState('');
  const [memories, setMemories] = useState<Memory[]>([]);
  useEffect(() => { loadMemories().then(setMemories); }, []);
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  useEffect(() => { voicesFor(settings.lang).then(setVoices); }, [settings.lang]);
  const voiceKey = settings.lang === 'zh' ? 'voiceZh' : 'voiceEn';
  const curVoice = settings[voiceKey];
  const pickVoice = (id: string) => {
    update({ [voiceKey]: id } as Partial<Settings>);
    say(t.testSpeech, settings.lang, settings.speechRate, id);
  };

  const find = async () => {
    setFinding(true);
    setFindMsg(t.finding);
    const h = await glasses.findGlasses(settings.glassesHost);
    setFinding(false);
    if (h) {
      update({ glassesHost: h });
      setFindMsg(t.foundAt + h);
    } else setFindMsg(t.notFoundGlasses);
  };

  return (
    <SafeAreaView style={st.root}>
      <View style={st.header}>
        <Pressable style={st.smallBtn} onPress={onBack}><Text style={st.smallBtnText}>‹ {t.back}</Text></Pressable>
        <Text style={st.title}>{t.settings}</Text>
        <View style={{ width: 60 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 6 }} keyboardShouldPersistTaps="handled">
        <Text style={st.label}>{t.language}</Text>
        <View style={st.seg}>
          {(['zh', 'en'] as Lang[]).map((l) => (
            <Pressable key={l} style={[st.segItem, settings.lang === l && st.segOn]} onPress={() => update({ lang: l })}>
              <Text style={[st.segText, settings.lang === l && st.segTextOn]}>{l === 'zh' ? '简体中文' : 'English'}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={st.label}>{t.apiKey}</Text>
        <TextInput style={st.input} value={settings.apiKey} onChangeText={(v) => update({ apiKey: v })}
          autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="sk-..." />
        <Text style={st.label}>{t.aiModel}</Text>
        <TextInput style={st.input} value={settings.aiModel} onChangeText={(v) => update({ aiModel: v })} autoCapitalize="none" autoCorrect={false} />

        <Text style={st.label}>{t.glassesAddr}</Text>
        <TextInput style={st.input} value={settings.glassesHost} onChangeText={(v) => update({ glassesHost: v.trim() })}
          autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Pressable style={[st.bigBtn, { marginHorizontal: 0 }]} onPress={find} disabled={finding}>
          <Text style={st.bigBtnText}>{finding ? t.finding : '🔍 ' + t.findGlasses}</Text>
        </Pressable>
        {!!findMsg && <Text style={st.help}>{findMsg}</Text>}
        <Text style={st.help}>{t.hotspotHelp}</Text>

        <Text style={st.label}>{t.whisperModel}</Text>
        <View style={st.seg}>
          {(['small', 'base'] as const).map((m) => (
            <Pressable key={m} style={[st.segItem, settings.whisperModel === m && st.segOn]} onPress={() => update({ whisperModel: m })}>
              <Text style={[st.segText, settings.whisperModel === m && st.segTextOn]}>{m === 'small' ? t.modelSmall : t.modelBase}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={st.label}>{t.speechRate}: {settings.speechRate.toFixed(1)}</Text>
        <View style={st.seg}>
          {[0.8, 1.0, 1.2, 1.5].map((r) => (
            <Pressable key={r} style={[st.segItem, settings.speechRate === r && st.segOn]} onPress={() => update({ speechRate: r })}>
              <Text style={[st.segText, settings.speechRate === r && st.segTextOn]}>{r.toFixed(1)}</Text>
            </Pressable>
          ))}
          <Pressable style={st.segItem} onPress={() => say(t.testSpeech, settings.lang, settings.speechRate, curVoice)}>
            <Text style={st.segText}>🔊 {t.test}</Text>
          </Pressable>
        </View>

        <Text style={st.label}>{t.voice}</Text>
        <Pressable style={[st.voiceItem, !curVoice && st.segOn]} onPress={() => pickVoice('')}>
          <Text style={[st.segText, !curVoice && st.segTextOn]}>✨ {t.voiceAuto}{voices[0] ? `（${voices[0].label}）` : ''}</Text>
        </Pressable>
        {voices.length === 0 && <Text style={st.help}>{t.noVoices}</Text>}
        {voices.map((v) => (
          <Pressable key={v.id} style={[st.voiceItem, curVoice === v.id && st.segOn]} onPress={() => pickVoice(v.id)}>
            <Text style={[st.segText, curVoice === v.id && st.segTextOn]}>{v.quality} {v.label} · {v.language}</Text>
          </Pressable>
        ))}
        <Text style={st.help}>{t.voiceHelp}</Text>

        <View style={[st.row, { marginTop: 12 }]}>
          <Text style={[st.label, { flex: 1, marginTop: 0 }]}>{t.keepAwake}</Text>
          <Switch value={settings.keepAwake} onValueChange={(v) => update({ keepAwake: v })} />
        </View>

        <View style={[st.logHeader, { paddingHorizontal: 0 }]}>
          <Text style={st.section}>{t.memoryList} ({memories.length})</Text>
          {memories.length > 0 && (
            <Pressable onPress={async () => { await clearMemories(); setMemories([]); }}><Text style={st.link}>{t.deleteAll}</Text></Pressable>
          )}
        </View>
        {memories.length === 0 && <Text style={st.help}>{t.noMemories}</Text>}
        {[...memories].reverse().map((m, i) => (
          <View key={i} style={st.logItem}>
            <Text style={st.logMeta}>{m.time}</Text>
            <Text style={st.logText}>{m.description}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f4f5f7', paddingTop: Platform.OS === 'android' ? 32 : 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontSize: 20, fontWeight: '700', color: '#111' },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#fff', borderRadius: 8, borderWidth: 1, borderColor: '#ddd' },
  smallBtnText: { fontSize: 14, color: '#333' },
  card: { backgroundColor: '#fff', marginHorizontal: 16, borderRadius: 12, padding: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowLabel: { width: 70, fontWeight: '600', color: '#333' },
  rowValue: { flex: 1, color: '#555' },
  btnRow: { flexDirection: 'row', marginTop: 12, marginHorizontal: 12 },
  bigBtn: { flex: 1, marginHorizontal: 4, backgroundColor: '#3b6ef5', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  bigBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  dim: { opacity: 0.5 },
  talkBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', margin: 16, marginBottom: 8, backgroundColor: '#1f2937', borderRadius: 16, paddingVertical: 22 },
  talkActive: { backgroundColor: '#e67e22' },
  talkText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  inputRow: { flexDirection: 'row', marginHorizontal: 16, marginTop: 6, gap: 8 },
  input: { flex: 1, backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#ddd', paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  sendBtn: { backgroundColor: '#3b6ef5', borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' },
  sendText: { color: '#fff', fontWeight: '600' },
  logHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginTop: 12, marginBottom: 4 },
  section: { fontSize: 16, fontWeight: '700', color: '#111' },
  link: { color: '#3b6ef5' },
  logItem: { backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 6, borderRadius: 10, padding: 10 },
  logAssistant: { backgroundColor: '#eaf1ff' },
  logSystem: { backgroundColor: '#fff4e5' },
  logMeta: { fontSize: 11, color: '#888', marginBottom: 2 },
  logText: { fontSize: 15, color: '#222' },
  label: { fontSize: 14, fontWeight: '600', color: '#333', marginTop: 12 },
  help: { fontSize: 13, color: '#666', lineHeight: 19 },
  seg: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  segItem: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd' },
  voiceItem: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd' },
  segOn: { backgroundColor: '#3b6ef5', borderColor: '#3b6ef5' },
  segText: { color: '#333' },
  segTextOn: { color: '#fff', fontWeight: '600' },
});

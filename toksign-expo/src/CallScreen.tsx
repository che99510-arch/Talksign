import React, { useState } from 'react';
import {
  Platform, Pressable, StyleSheet, Text,
  TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { C, SHADOW } from './theme';
import { Person } from './types';

type Props = { person: Person; audio: boolean; onBack: () => void };

export default function CallScreen({ person, audio, onBack }: Props) {
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [panel, setPanel] = useState<'captions' | 'sign' | 'text'>('captions');
  const [callText, setCallText] = useState('');
  const [captions, setCaptions] = useState([
    'Hey, good morning — did the call start okay?',
    'I can see you perfectly now.',
  ]);

  const send = () => {
    if (!callText.trim()) return;
    setCaptions((c) => [...c, callText.trim()]);
    setCallText('');
    setPanel('captions');
  };

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <View style={s.header}>
        <Pressable onPress={onBack} style={s.backBtn}>
          <Text style={s.backIcon}>{'<'}</Text>
        </Pressable>
        <View style={s.callStatus}>
          <View style={s.liveDot} />
          <Text style={s.callStatusText}>{audio ? 'AUDIO CALL' : 'VIDEO CALL'} · 04:28</Text>
        </View>
        <Pressable style={s.moreBtn}>
          <Text style={s.moreIcon}>⋮</Text>
        </Pressable>
      </View>

      <View style={[s.videoStage, audio && { height: 200 }]}>
        <View style={[StyleSheet.absoluteFill, s.videoBg]} />
        <View style={s.glowOne} />
        <View style={s.glowTwo} />
        <View style={s.remotePerson}>
          <Text style={{ fontSize: 80 }}>{person.face}</Text>
          <Text style={s.remoteName}>{person.name}</Text>
        </View>
        {!audio && (
          <View style={s.selfPreview}>
            <Text style={{ fontSize: 30 }}>{camOn ? '🙂' : '◉'}</Text>
            <Text style={s.selfLabel}>{camOn ? 'You' : 'Off'}</Text>
          </View>
        )}
        <View style={s.captionOverlay}>
          <Text style={s.captionLabel}>LIVE CAPTION</Text>
          <Text style={s.captionText}>{captions[captions.length - 1]}</Text>
        </View>
      </View>

      <View style={s.controls}>
        <CallBtn icon={micOn ? '🎤' : '🔇'} label={micOn ? 'Mute' : 'Unmute'} onPress={() => setMicOn(!micOn)} />
        <CallBtn icon={camOn ? '📹' : '📷'} label={camOn ? 'Camera' : 'Video on'} onPress={() => setCamOn(!camOn)} />
        <CallBtn icon="💬" label="Captions" onPress={() => setPanel('captions')} active={panel === 'captions'} />
        <CallBtn icon="🤟" label="Signs" onPress={() => setPanel('sign')} active={panel === 'sign'} />
        <Pressable style={s.endBtn} onPress={onBack}>
          <Text style={{ fontSize: 22 }}>📵</Text>
        </Pressable>
      </View>

      <View style={s.interpPanel}>
        <Text style={s.interpTitle}>Interpreter Panel</Text>
        <View style={s.panelTabs}>
          {(['captions', 'sign', 'text'] as const).map((t) => (
            <Pressable key={t} onPress={() => setPanel(t)} style={[s.panelTab, panel === t && s.panelTabActive]}>
              <Text style={[s.panelTabText, panel === t && s.panelTabTextActive]}>
                {t === 'captions' ? 'Captions' : t === 'sign' ? 'Sign to Text' : 'Text to Sign'}
              </Text>
            </Pressable>
          ))}
        </View>
        {panel === 'captions' && (
          <View style={s.captionList}>
            {captions.slice(-3).map((line, i) => (
              <Text key={i} style={[s.captionLine, i === captions.slice(-3).length - 1 && s.captionLineCurrent]}>
                {i === captions.slice(-3).length - 1 ? person.name + '  ·  ' : 'You  ·  '}{line}
              </Text>
            ))}
          </View>
        )}
        {panel === 'sign' && (
          <View style={s.signPanel}>
            <View style={s.confDot} />
            <Text style={s.signGloss}>HELLO!</Text>
            <Text style={s.confText}> · high confidence</Text>
          </View>
        )}
        {panel === 'text' && (
          <View style={s.textPanel}>
            <TextInput
              value={callText} onChangeText={setCallText} onSubmitEditing={send}
              placeholder="Type to show as signs…" placeholderTextColor={C.faint}
              style={s.textInput}
            />
            <Pressable onPress={send} style={s.textSend}>
              <Text style={{ color: '#FFF', fontSize: 16 }}>{'>'}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

function CallBtn({ icon, label, onPress, active }: { icon: string; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={onPress} style={s.callBtn}>
      <View style={[s.callBtnCircle, active && { backgroundColor: C.primary }]}>
        <Text style={{ fontSize: 20 }}>{icon}</Text>
      </View>
      <Text style={s.callBtnLabel}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0D0D1A' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  backBtn: { padding: 8 },
  backIcon: { color: '#FFF', fontSize: 22, fontWeight: '700' },
  callStatus: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.green },
  callStatusText: { color: '#FFFFFFBB', fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  moreBtn: { padding: 8 },
  moreIcon: { color: '#FFF', fontSize: 22 },
  videoStage: {
    height: '38%', minHeight: 240, maxHeight: 320,
    marginHorizontal: 12, borderRadius: 24, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  videoBg: { backgroundColor: '#1A1060' },
  glowOne: {
    position: 'absolute', width: 220, height: 220, borderRadius: 110,
    backgroundColor: C.primary + '22', top: -80, right: -40,
  },
  glowTwo: {
    position: 'absolute', width: 160, height: 160, borderRadius: 80,
    backgroundColor: '#FFFFFF10', left: -50, bottom: -50,
  },
  remotePerson: { alignItems: 'center' },
  remoteName: { color: '#FFF', fontWeight: '700', fontSize: 14, marginTop: 6 },
  selfPreview: {
    position: 'absolute', right: 12, top: 12, width: 72, height: 90,
    borderRadius: 16, backgroundColor: '#FFFFFF33', alignItems: 'center', justifyContent: 'center',
  },
  selfLabel: { color: '#FFF', fontSize: 9, marginTop: 3 },
  captionOverlay: {
    position: 'absolute', left: 12, right: 12, bottom: 12,
    backgroundColor: '#000000BB', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8,
  },
  captionLabel: { color: '#A8D8FF', fontSize: 8, fontWeight: '800', letterSpacing: 1, marginBottom: 3 },
  captionText: { color: '#FFF', fontSize: 12, lineHeight: 17 },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16, paddingVertical: 14 },
  callBtn: { alignItems: 'center', gap: 5 },
  callBtnCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF1A', alignItems: 'center', justifyContent: 'center' },
  callBtnLabel: { color: '#FFFFFFBB', fontSize: 9.5, fontWeight: '600' },
  endBtn: { width: 54, height: 48, borderRadius: 24, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', ...SHADOW.md },
  interpPanel: { flex: 1, marginHorizontal: 12, marginBottom: 12, backgroundColor: C.white, borderRadius: 22, padding: 14, ...SHADOW.md },
  interpTitle: { color: C.ink, fontWeight: '800', fontSize: 14, marginBottom: 10 },
  panelTabs: { flexDirection: 'row', backgroundColor: C.bgGrey, borderRadius: 12, padding: 3, marginBottom: 12 },
  panelTab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10 },
  panelTabActive: { backgroundColor: C.white, ...SHADOW.sm },
  panelTabText: { fontSize: 10, fontWeight: '700', color: C.muted },
  panelTabTextActive: { color: C.primary },
  captionList: { gap: 6 },
  captionLine: { color: C.muted, fontSize: 12, lineHeight: 18 },
  captionLineCurrent: { color: C.ink, fontWeight: '600' },
  signPanel: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 },
  confDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.green },
  signGloss: { fontSize: 18, fontWeight: '900', color: C.ink },
  confText: { color: C.green, fontSize: 11, fontWeight: '600' },
  textPanel: { flexDirection: 'row', gap: 8, marginTop: 8 },
  textInput: { flex: 1, backgroundColor: C.bgGrey, borderRadius: 12, height: 42, paddingHorizontal: 12, fontSize: 13, color: C.ink },
  textSend: { width: 42, height: 42, backgroundColor: C.primary, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

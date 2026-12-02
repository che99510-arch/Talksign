import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft, Captions, EllipsisVertical, Hand, Mic, MicOff, PhoneOff, Send, UserRound, Video, VideoOff,
  type LucideIcon,
} from 'lucide-react-native';
import Avatar from './Avatar';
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

  const recentCaptions = captions.slice(-3);

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <View style={s.header}>
        <Pressable onPress={onBack} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Back to chat">
          <ArrowLeft size={24} color={C.white} strokeWidth={2} />
        </Pressable>
        <View style={s.callStatus}>
          <View style={s.liveDot} />
          <Text style={s.callStatusText}>{audio ? 'AUDIO CALL' : 'VIDEO CALL'} · 04:28</Text>
        </View>
        <Pressable style={s.iconBtn} accessibilityRole="button" accessibilityLabel="More call options">
          <EllipsisVertical size={22} color={C.white} strokeWidth={2} />
        </Pressable>
      </View>

      <View style={[s.videoStage, audio && s.videoStageAudio]}>
        <View style={[StyleSheet.absoluteFill, s.videoBg]} />
        <View style={s.glowOne} />
        <View style={s.glowTwo} />
        <View style={s.remotePerson}>
          <Avatar name={person.name} size={audio ? 88 : 104} color={person.color} />
          <Text style={s.remoteName}>{person.name}</Text>
        </View>
        {!audio && (
          <View style={s.selfPreview} accessibilityLabel={camOn ? 'Your camera is on' : 'Your camera is off'}>
            {camOn
              ? <UserRound size={28} color={C.white} strokeWidth={1.8} />
              : <VideoOff size={24} color={C.white} strokeWidth={1.8} />}
            <Text style={s.selfLabel}>{camOn ? 'You' : 'Camera off'}</Text>
          </View>
        )}
        <View style={s.captionOverlay} accessibilityLiveRegion="polite">
          <Text style={s.captionLabel}>LIVE CAPTION</Text>
          <Text style={s.captionText}>{captions[captions.length - 1]}</Text>
        </View>
      </View>

      <View style={s.controls}>
        <CallBtn
          Icon={micOn ? Mic : MicOff}
          label={micOn ? 'Mute' : 'Unmute'}
          onPress={() => setMicOn(!micOn)}
        />
        <CallBtn
          Icon={camOn ? Video : VideoOff}
          label={camOn ? 'Camera' : 'Video on'}
          onPress={() => setCamOn(!camOn)}
        />
        <CallBtn
          Icon={Captions}
          label="Captions"
          onPress={() => setPanel('captions')}
          active={panel === 'captions'}
        />
        <CallBtn
          Icon={Hand}
          label="Signs"
          onPress={() => setPanel('sign')}
          active={panel === 'sign'}
        />
        <Pressable
          style={s.endBtn}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="End call"
        >
          <PhoneOff size={22} color={C.white} strokeWidth={2} />
        </Pressable>
      </View>

      <View style={s.interpPanel}>
        <Text style={s.interpTitle}>Interpreter panel</Text>
        <View style={s.panelTabs} accessibilityRole="tablist">
          {(['captions', 'sign', 'text'] as const).map((t) => {
            const active = panel === t;
            return (
              <Pressable
                key={t}
                onPress={() => setPanel(t)}
                style={[s.panelTab, active && s.panelTabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={t === 'captions' ? 'Captions' : t === 'sign' ? 'Sign to text' : 'Text to sign'}
              >
                <Text style={[s.panelTabText, active && s.panelTabTextActive]}>
                  {t === 'captions' ? 'Captions' : t === 'sign' ? 'Sign to text' : 'Text to sign'}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {panel === 'captions' && (
          <View style={s.captionList}>
            {recentCaptions.map((line, i) => {
              const current = i === recentCaptions.length - 1;
              return (
                <Text key={i} style={[s.captionLine, current && s.captionLineCurrent]}>
                  {current ? person.name : 'You'}
                  {'  ·  '}
                  {line}
                </Text>
              );
            })}
          </View>
        )}
        {panel === 'sign' && (
          <View style={s.signPanel}>
            <View style={s.confDot} />
            <Text style={s.signGloss}>HELLO!</Text>
            <Text style={s.confText}>High confidence</Text>
          </View>
        )}
        {panel === 'text' && (
          <View style={s.textPanel}>
            <TextInput
              value={callText}
              onChangeText={setCallText}
              onSubmitEditing={send}
              placeholder="Type to show as signs…"
              placeholderTextColor={C.faint}
              style={s.textInput}
              accessibilityLabel="Text to show as signs"
            />
            <Pressable onPress={send} style={s.textSend} accessibilityRole="button" accessibilityLabel="Show as signs">
              <Send size={18} color={C.white} strokeWidth={2} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

function CallBtn({
  Icon, label, onPress, active,
}: {
  Icon: LucideIcon;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={s.callBtn}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
    >
      <View style={[s.callBtnCircle, active && { backgroundColor: C.primary }]}>
        <Icon size={22} color={C.white} strokeWidth={1.9} />
      </View>
      <Text style={s.callBtnLabel}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0D0D1A' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  iconBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  callStatus: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.green },
  callStatusText: { color: '#FFFFFFCC', fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  videoStage: {
    flex: 1, maxHeight: 360, minHeight: 240,
    marginHorizontal: 12, borderRadius: 24, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  videoStageAudio: { flex: 0, height: 200, minHeight: 200 },
  videoBg: { backgroundColor: '#1A1060' },
  glowOne: {
    position: 'absolute', width: 220, height: 220, borderRadius: 110,
    backgroundColor: C.primary + '22', top: -80, right: -40,
  },
  glowTwo: {
    position: 'absolute', width: 160, height: 160, borderRadius: 80,
    backgroundColor: '#FFFFFF10', left: -50, bottom: -50,
  },
  remotePerson: { alignItems: 'center', gap: 10 },
  remoteName: { color: C.white, fontWeight: '700', fontSize: 15 },
  selfPreview: {
    position: 'absolute', right: 12, top: 12, width: 76, height: 96,
    borderRadius: 16, backgroundColor: '#FFFFFF26', alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  selfLabel: { color: C.white, fontSize: 11, fontWeight: '600' },
  captionOverlay: {
    position: 'absolute', left: 12, right: 12, bottom: 12,
    backgroundColor: '#000000BB', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8,
  },
  captionLabel: { color: '#A8D8FF', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 3 },
  captionText: { color: C.white, fontSize: 14, lineHeight: 20 },
  controls: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 14, paddingVertical: 14, paddingHorizontal: 8,
  },
  callBtn: { alignItems: 'center', gap: 6, minWidth: 56 },
  callBtnCircle: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF1F',
    alignItems: 'center', justifyContent: 'center',
  },
  callBtnLabel: { color: '#FFFFFFCC', fontSize: 11, fontWeight: '600' },
  endBtn: {
    width: 60, height: 52, borderRadius: 26, backgroundColor: C.red,
    alignItems: 'center', justifyContent: 'center', ...SHADOW.md,
  },
  interpPanel: { flex: 1, marginHorizontal: 12, marginBottom: 12, backgroundColor: C.white, borderRadius: 22, padding: 14, ...SHADOW.md },
  interpTitle: { color: C.ink, fontWeight: '800', fontSize: 15, marginBottom: 10 },
  panelTabs: { flexDirection: 'row', backgroundColor: C.bgGrey, borderRadius: 12, padding: 3, marginBottom: 12 },
  panelTab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  panelTabActive: { backgroundColor: C.white, ...SHADOW.sm },
  panelTabText: { fontSize: 12, fontWeight: '700', color: C.muted },
  panelTabTextActive: { color: C.primary },
  captionList: { gap: 8 },
  captionLine: { color: C.muted, fontSize: 14, lineHeight: 20 },
  captionLineCurrent: { color: C.ink, fontWeight: '600' },
  signPanel: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 },
  confDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.green },
  signGloss: { fontSize: 18, fontWeight: '900', color: C.ink },
  confText: { color: C.greenDark, fontSize: 12, fontWeight: '600' },
  textPanel: { flexDirection: 'row', gap: 8, marginTop: 8 },
  textInput: { flex: 1, backgroundColor: C.bgGrey, borderRadius: 12, minHeight: 46, paddingHorizontal: 12, fontSize: 15, color: C.ink },
  textSend: { width: 46, height: 46, backgroundColor: C.primary, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

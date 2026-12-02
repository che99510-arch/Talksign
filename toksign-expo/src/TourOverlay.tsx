import React, { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronLeft, ChevronRight, Hand, PlayCircle } from 'lucide-react-native';
import { C, SHADOW } from './theme';
import type { Tab } from './types';

export type TourResult = 'completed' | 'skipped';
export type TourTarget = { x: number; y: number; width: number; height: number };

type TourStep = {
  id: string;
  tab: Tab;
  title: string;
  body: string;
};

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'chats',
    tab: 'chats',
    title: 'Chats',
    body: 'Message the people you talk with in text or sign. Your conversations and contacts live here.',
  },
  {
    id: 'calls',
    tab: 'calls',
    title: 'Calls',
    body: 'Start audio or video calls from here, and see your recent calls.',
  },
  {
    id: 'interpreter',
    tab: 'calls',
    title: 'AI Interpreter',
    body: 'AI helps recognise signs in the Sign Camera, turns speech into text, adds live captions, and shows supported sign-language output in Text to Sign.',
  },
  {
    id: 'communication',
    tab: 'profile',
    title: 'Communication profile',
    body: 'Choose how you communicate, your app language and your sign system. TokSign uses this to set up the right tools.',
  },
  {
    id: 'accessibility',
    tab: 'profile',
    title: 'Accessibility settings',
    body: 'Adjust caption text size, high contrast and auto-play for sign clips.',
  },
  {
    id: 'profile',
    tab: 'profile',
    title: 'Your profile',
    body: 'Add a profile photo, a display name and a unique @username. Manage your account, sign out and replay this tour from here.',
  },
];

type LayerProps = {
  appName: string;
  target?: TourTarget | null;
  onClose: (result: TourResult) => void;
  onStepChange?: (tab: Tab) => void;
};

export function TourLayer({ appName, target, onClose, onStepChange }: LayerProps) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  }, [fade, started, index]);

  useEffect(() => {
    if (started) onStepChange?.(TOUR_STEPS[index].tab);
  }, [started, index]);

  const total = TOUR_STEPS.length;
  const step = TOUR_STEPS[index];
  const isLast = index === total - 1;
  const spot = started && target && size.width > 0 ? target : null;

  const onLayout = (e: LayoutChangeEvent) => setSize(e.nativeEvent.layout);

  return (
    <View style={s.layer} onLayout={onLayout}>
      {spot ? (
        <Spotlight target={spot} width={size.width} height={size.height} />
      ) : (
        <View style={[s.dim, s.fill]} />
      )}
      <View
        style={[s.cardWrap, spot && { justifyContent: 'flex-end', paddingBottom: size.height - spot.y + 12 }]}
        pointerEvents="box-none"
      >
        <Animated.View
          style={[s.card, spot && { maxHeight: Math.max(260, spot.y - 24) }, { opacity: fade }]}
          accessibilityViewIsModal
        >
          {!started ? (
            <View style={s.intro}>
              <View style={s.introIcon}>
                <Hand size={36} color={C.primary} strokeWidth={1.8} />
              </View>
              <Text style={s.title} accessibilityRole="header">Welcome to {appName}</Text>
              <Text style={s.body}>Discover a new way to communicate through Sign, Speech, and Text.</Text>
              <Pressable
                onPress={() => setStarted(true)}
                accessibilityRole="button"
                accessibilityLabel="Start tour"
                style={({ pressed }) => [s.primaryBtn, pressed && s.pressed]}
              >
                <PlayCircle size={20} color={C.white} strokeWidth={2} />
                <Text style={s.primaryBtnText}>Start tour</Text>
              </Pressable>
              <Pressable
                onPress={() => onClose('skipped')}
                accessibilityRole="button"
                accessibilityLabel="Skip tour"
                style={s.textBtn}
              >
                <Text style={s.textBtnText}>Skip tour</Text>
              </Pressable>
            </View>
          ) : (
            <View style={s.stepWrap}>
              <View style={s.stepHeader}>
                <Text style={s.progress} accessibilityLabel={`Step ${index + 1} of ${total}`}>
                  {index + 1} of {total}
                </Text>
                <Pressable
                  onPress={() => onClose('skipped')}
                  accessibilityRole="button"
                  accessibilityLabel="Skip tour"
                  style={s.textBtn}
                >
                  <Text style={s.textBtnText}>Skip</Text>
                </Pressable>
              </View>
              <View style={s.segments} accessible={false}>
                {TOUR_STEPS.map((item, i) => (
                  <View key={item.id} style={[s.segment, i <= index && s.segmentOn]} />
                ))}
              </View>
              <ScrollView style={s.stepScroll} showsVerticalScrollIndicator={false}>
                <Text style={s.title} accessibilityRole="header">{step.title}</Text>
                <Text style={s.body}>{step.body}</Text>
              </ScrollView>
              <View style={s.footer}>
                <Pressable
                  onPress={() => setIndex((i) => Math.max(0, i - 1))}
                  disabled={index === 0}
                  accessibilityRole="button"
                  accessibilityLabel="Previous step"
                  accessibilityState={{ disabled: index === 0 }}
                  style={({ pressed }) => [s.navBtn, index === 0 && s.navBtnDisabled, pressed && s.pressed]}
                >
                  <ChevronLeft size={18} color={index === 0 ? C.faint : C.primary} strokeWidth={2} />
                  <Text style={[s.navBtnText, index === 0 && { color: C.faint }]}>Previous</Text>
                </Pressable>
                {isLast ? (
                  <Pressable
                    onPress={() => onClose('completed')}
                    accessibilityRole="button"
                    accessibilityLabel="Finish tour"
                    style={({ pressed }) => [s.primaryBtn, s.finishBtn, pressed && s.pressed]}
                  >
                    <Check size={18} color={C.white} strokeWidth={2.2} />
                    <Text style={s.primaryBtnText}>Finish</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => setIndex((i) => Math.min(total - 1, i + 1))}
                    accessibilityRole="button"
                    accessibilityLabel="Next step"
                    style={({ pressed }) => [s.primaryBtn, s.finishBtn, pressed && s.pressed]}
                  >
                    <Text style={s.primaryBtnText}>Next</Text>
                    <ChevronRight size={18} color={C.white} strokeWidth={2} />
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </Animated.View>
      </View>
    </View>
  );
}

function Spotlight({ target, width, height }: { target: TourTarget; width: number; height: number }) {
  const bottom = target.y + target.height;
  const right = target.x + target.width;
  return (
    <>
      <View style={[s.dim, { left: 0, top: 0, width, height: target.y }]} />
      <View style={[s.dim, { left: 0, top: bottom, width, height: Math.max(0, height - bottom) }]} />
      <View style={[s.dim, { left: 0, top: target.y, width: target.x, height: target.height }]} />
      <View style={[s.dim, { left: right, top: target.y, width: Math.max(0, width - right), height: target.height }]} />
      <View
        pointerEvents="none"
        style={[
          s.ring,
          { left: target.x - 3, top: target.y - 3, width: target.width + 6, height: target.height + 6 },
        ]}
      />
    </>
  );
}

type ModalProps = {
  visible: boolean;
  appName: string;
  onClose: (result: TourResult) => void;
};

export default function TourOverlay({ visible, appName, onClose }: ModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => onClose('skipped')}
    >
      {visible ? <TourLayer appName={appName} onClose={onClose} /> : null}
    </Modal>
  );
}

const s = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, elevation: 50 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  dim: { position: 'absolute', backgroundColor: '#0B1A2EB8' },
  ring: {
    position: 'absolute', borderRadius: 16, borderWidth: 3, borderColor: C.primaryLight,
  },
  cardWrap: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    padding: 20, justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: C.white,
    borderRadius: 20,
    padding: 22,
    maxHeight: '90%',
    ...SHADOW.md,
  },
  intro: { alignItems: 'stretch', gap: 12 },
  introIcon: {
    width: 64, height: 64, borderRadius: 18, backgroundColor: C.primaryLight,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  title: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  body: { fontSize: 15, lineHeight: 22, color: C.inkMid },
  stepWrap: { gap: 14 },
  stepHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progress: { fontSize: 13, fontWeight: '700', color: C.primary, letterSpacing: 0.3 },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: C.line },
  segmentOn: { backgroundColor: C.primary },
  stepScroll: { flexGrow: 0 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    minHeight: 50, paddingHorizontal: 20, borderRadius: 14, backgroundColor: C.primary,
  },
  finishBtn: { flex: 1 },
  primaryBtnText: { color: C.white, fontSize: 16, fontWeight: '700' },
  textBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  textBtnText: { color: C.muted, fontSize: 15, fontWeight: '600' },
  navBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 50,
    paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: C.primary,
  },
  navBtnDisabled: { borderColor: C.line },
  navBtnText: { color: C.primary, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.85 },
});

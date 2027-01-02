import { AudioSession, registerGlobals } from '@livekit/react-native';

import { createMediaEngine } from './liveMedia';

registerGlobals();

async function pickOutput(on: boolean): Promise<void> {
  const outputs = await AudioSession.getAudioOutputs();
  const wanted = on ? 'speaker' : 'earpiece';
  const target = outputs.find((output) => output === wanted) ?? outputs.find((output) => output === 'default');
  if (!target) throw new Error(on ? 'No speaker output is available on this device.' : 'No earpiece output is available.');
  await AudioSession.selectAudioOutput(target);
}

export const mediaEngine = createMediaEngine({
  beforeConnect: () => AudioSession.startAudioSession(),
  afterDisconnect: () => AudioSession.stopAudioSession(),
  setSpeaker: pickOutput,
});

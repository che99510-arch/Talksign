import type { GroupCall } from '../api/types';
import type { RemoteTile } from './mediaTypes';

export const SPEAKER_HOLD_MS = 1500;
export const SIGNING_TOPIC = 'signing';
export const SIGNING_HEARTBEAT_MS = 3000;
export const SIGNING_STALE_MS = 9000;

export type ActiveSpeaker = { identity: string; at: number } | null;

export function nextActiveSpeaker(
  previous: ActiveSpeaker,
  speaking: string[],
  now: number,
  holdMs: number = SPEAKER_HOLD_MS,
): ActiveSpeaker {
  if (speaking.length === 0) return previous;
  if (previous && speaking.includes(previous.identity)) {
    return { identity: previous.identity, at: now };
  }
  if (previous && now - previous.at < holdMs) return previous;
  return { identity: speaking[0], at: now };
}

export function chooseSpotlight(options: {
  selfIdentity: string;
  pinnedIdentity: string | null;
  signers: string[];
  selfSigning: boolean;
  activeSpeaker: ActiveSpeaker;
  remotes: RemoteTile[];
}): string {
  const present = new Set([options.selfIdentity, ...options.remotes.map((tile) => tile.identity)]);
  if (options.pinnedIdentity && present.has(options.pinnedIdentity)) return options.pinnedIdentity;
  const remoteSigner = options.signers.find((identity) => identity !== options.selfIdentity && present.has(identity));
  if (remoteSigner) return remoteSigner;
  if (options.selfSigning) return options.selfIdentity;
  if (options.activeSpeaker && present.has(options.activeSpeaker.identity)) {
    return options.activeSpeaker.identity;
  }
  return options.remotes[0]?.identity ?? options.selfIdentity;
}

export function withMember(signers: string[], identity: string, active: boolean): string[] {
  if (!active) return signers.filter((item) => item !== identity);
  return signers.includes(identity) ? signers : [...signers, identity];
}

export function pruneStale(
  signers: string[],
  lastSeen: Record<string, number>,
  now: number,
  staleMs: number = SIGNING_STALE_MS,
): string[] {
  const kept = signers.filter((identity) => now - (lastSeen[identity] ?? 0) <= staleMs);
  return kept.length === signers.length ? signers : kept;
}

export function encodeSigning(active: boolean): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(JSON.stringify({ active }));
}

export function parseSigning(payload: Uint8Array): boolean | null {
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(payload));
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null) return null;
  const { active } = body as { active?: unknown };
  return typeof active === 'boolean' ? active : null;
}

export function liveGroupCallFor(conversationId: number, calls: GroupCall[]): GroupCall | null {
  return (
    calls.find((call) => call.conversation_id === conversationId && call.status === 'active') ?? null
  );
}

export function captionNotice(selfOn: boolean, remoteViewers: number): string | null {
  const total = remoteViewers + (selfOn ? 1 : 0);
  if (total === 0) return null;
  const who = total === 1 && selfOn ? 'for you' : `for ${total} ${total === 1 ? 'person' : 'people'} in this call`;
  return `Captions are on ${who}. Speech from people who share it is transcribed. Nothing is saved.`;
}

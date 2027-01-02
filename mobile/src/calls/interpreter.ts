import type { InterpreterRequest } from '../api/types';

export type InterpreterView =
  | { kind: 'none' }
  | { kind: 'awaiting_peer' }
  | { kind: 'awaiting_me' }
  | { kind: 'queued' }
  | { kind: 'connected' };

export function interpreterView(request: InterpreterRequest | null, myId: number): InterpreterView {
  if (!request) return { kind: 'none' };
  switch (request.status) {
    case 'awaiting_consent':
      return request.requested_by_id === myId ? { kind: 'awaiting_peer' } : { kind: 'awaiting_me' };
    case 'queued':
      return { kind: 'queued' };
    case 'connected':
      return { kind: 'connected' };
    default:
      return { kind: 'none' };
  }
}

export function interpreterStatusText(view: InterpreterView, peerName: string): string {
  switch (view.kind) {
    case 'awaiting_peer':
      return `Waiting for ${peerName} to agree to an interpreter.`;
    case 'awaiting_me':
      return `${peerName} asks for a sign language interpreter to join this call.`;
    case 'queued':
      return 'Looking for an interpreter. This can take a while.';
    case 'connected':
      return 'An interpreter is connected to this call.';
    case 'none':
      return '';
  }
}

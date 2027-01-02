import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '../api/client';
import type { InterpreterRequest } from '../api/types';
import { ErrorText, PrimaryButton, TextButton } from '../components/ui';
import { useInboxEvents } from '../realtime/InboxProvider';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { interpreterStatusText, interpreterView } from './interpreter';

export function InterpreterPanel({ callId, selfId, peerName }: { callId: number; selfId: number; peerName: string }) {
  const { styles } = useThemedStyles(createStyles);
  const { calls: callApi } = useSession();
  const [request, setRequest] = useState<InterpreterRequest | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heardFromServer = useRef(false);

  useEffect(() => {
    let active = true;
    callApi
      .getInterpreter(callId)
      .then((loaded) => {
        if (active && !heardFromServer.current) setRequest(loaded);
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught));
      });
    return () => {
      active = false;
    };
  }, [callApi, callId]);

  useInboxEvents({
    onEvent: (event) => {
      if (event.type !== 'interpreter.updated') return;
      const data = event.data as InterpreterRequest | null;
      if (!data || data.call_id !== callId) return;
      heardFromServer.current = true;
      setRequest(data);
    },
  });

  async function run(action: () => Promise<InterpreterRequest>) {
    setBusy(true);
    setError(null);
    try {
      const updated = await action();
      heardFromServer.current = true;
      setRequest(updated);
      setConfirming(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const view = interpreterView(request, selfId);
  const declined = request?.status === 'declined';

  return (
    <View style={styles.panel} accessibilityLiveRegion="polite">
      <Text style={styles.title}>Sign language interpreter</Text>

      {view.kind === 'none' ? (
        <>
          {declined ? <Text style={styles.body}>{peerName} did not agree to an interpreter. You can ask again.</Text> : null}
          {confirming ? (
            <>
              <Text style={styles.body}>
                An interpreter will be able to see and hear this call. {peerName} must agree first. Requests are handled by
                our team for now, so it can take a while.
              </Text>
              <PrimaryButton label="Ask for an interpreter" disabled={busy} onPress={() => run(() => callApi.requestInterpreter(callId))} />
              <TextButton label="Not now" disabled={busy} onPress={() => setConfirming(false)} />
            </>
          ) : (
            <PrimaryButton label="Request an interpreter" disabled={busy} onPress={() => setConfirming(true)} />
          )}
        </>
      ) : (
        <>
          <Text style={styles.body}>{interpreterStatusText(view, peerName)}</Text>
          {view.kind === 'awaiting_me' ? (
            <>
              <PrimaryButton label="Agree" disabled={busy} onPress={() => run(() => callApi.respondInterpreter(request!.id, true))} />
              <TextButton label="Decline" disabled={busy} onPress={() => run(() => callApi.respondInterpreter(request!.id, false))} />
            </>
          ) : null}
          {view.kind === 'awaiting_peer' || view.kind === 'queued' ? (
            <TextButton label="Cancel request" disabled={busy} onPress={() => run(() => callApi.closeInterpreter(request!.id))} />
          ) : null}
          {view.kind === 'connected' ? (
            <TextButton label="End interpreter" disabled={busy} onPress={() => run(() => callApi.closeInterpreter(request!.id))} />
          ) : null}
        </>
      )}

      <ErrorText message={error} />
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) =>
  StyleSheet.create({
    panel: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    title: { ...type.title, fontSize: 16 },
    body: { ...type.body, fontSize: 15, lineHeight: 21, color: colors.body },
  });

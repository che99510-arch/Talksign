import React, { useState } from 'react';

import { loginWithPassword } from './authApi';
import { ApiRequestError } from './api';
import { AuthFrame, ErrorBanner, LinkButton, PrimaryButton, TextField } from './authUi';
import type { TokenPair, User } from './types';

type Props = {
  onBack: () => void;
  onSignedIn: (tokens: TokenPair, user: User) => Promise<void>;
  onRegister: () => void;
  onPhoneLogin: () => void;
};

type Errors = { identifier?: string; password?: string };

export default function LoginScreen({ onBack, onSignedIn, onRegister, onPhoneLogin }: Props) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);

  const validate = (): boolean => {
    const next: Errors = {};
    if (!identifier.trim()) next.identifier = 'Enter your email address or phone number.';
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    setBanner('');
    if (!validate()) return;
    setBusy(true);
    try {
      const response = await loginWithPassword(identifier.trim(), password);
      await onSignedIn({ access: response.access, refresh: response.refresh }, response.user);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Could not sign in. Try again.');
      if (err instanceof ApiRequestError && err.fieldErrors.identifier) {
        setErrors((prev) => ({ ...prev, identifier: err.fieldErrors.identifier }));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      title="Welcome back"
      subtitle="Sign in with your email or phone number and password."
      onBack={onBack}
    >
      <ErrorBanner message={banner} />

      <TextField
        label="Email or phone number"
        value={identifier}
        onChangeText={(value) => {
          setIdentifier(value);
          setErrors((prev) => ({ ...prev, identifier: undefined }));
        }}
        error={errors.identifier}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        placeholder="you@example.com or +447911123456"
        returnKeyType="next"
        editable={!busy}
      />

      <TextField
        label="Password"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setErrors((prev) => ({ ...prev, password: undefined }));
        }}
        error={errors.password}
        secure
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        editable={!busy}
      />

      <PrimaryButton label="Sign in" onPress={submit} busy={busy} />
      <LinkButton label="Create a new account" onPress={onRegister} />
      <LinkButton label="Use a phone code instead" onPress={onPhoneLogin} />
    </AuthFrame>
  );
}

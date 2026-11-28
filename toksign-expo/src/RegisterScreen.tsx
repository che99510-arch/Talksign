import React, { useState } from 'react';

import { ApiRequestError } from './api';
import { registerWithPassword } from './authApi';
import { AuthFrame, ErrorBanner, LinkButton, PrimaryButton, TextField } from './authUi';
import type { TokenPair, User } from './types';

type Props = {
  onBack: () => void;
  onSignedIn: (tokens: TokenPair, user: User) => Promise<void>;
  onLogin: () => void;
  onPhoneLogin: () => void;
};

type Field = 'fullName' | 'email' | 'phone' | 'password';
type Errors = Partial<Record<Field, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

const SERVER_FIELD_MAP: Record<string, Field> = {
  full_name: 'fullName',
  email: 'email',
  phone_number: 'phone',
  password: 'password',
};

export default function RegisterScreen({ onBack, onSignedIn, onLogin, onPhoneLogin }: Props) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);

  const clearError = (field: Field) =>
    setErrors((prev) => ({ ...prev, [field]: undefined }));

  const validate = (): boolean => {
    const next: Errors = {};
    if (!fullName.trim()) next.fullName = 'Enter your full name.';
    if (!EMAIL_PATTERN.test(email.trim())) next.email = 'Enter a valid email address.';
    if (password.length < MIN_PASSWORD_LENGTH) {
      next.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    setBanner('');
    if (!validate()) return;
    setBusy(true);
    try {
      const response = await registerWithPassword({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        phoneNumber: phone.trim() || undefined,
      });
      await onSignedIn({ access: response.access, refresh: response.refresh }, response.user);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Could not create your account. Try again.');
      if (err instanceof ApiRequestError) {
        const mapped: Errors = {};
        for (const [key, message] of Object.entries(err.fieldErrors)) {
          const field = SERVER_FIELD_MAP[key];
          if (field) mapped[field] = message;
        }
        setErrors((prev) => ({ ...prev, ...mapped }));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      title="Create your account"
      subtitle="Use your email and a password. You can add a phone number now or later."
      onBack={onBack}
    >
      <ErrorBanner message={banner} />

      <TextField
        label="Full name"
        value={fullName}
        onChangeText={(value) => { setFullName(value); clearError('fullName'); }}
        error={errors.fullName}
        autoCapitalize="words"
        textContentType="name"
        autoComplete="name"
        returnKeyType="next"
        editable={!busy}
      />

      <TextField
        label="Email address"
        value={email}
        onChangeText={(value) => { setEmail(value); clearError('email'); }}
        error={errors.email}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        returnKeyType="next"
        editable={!busy}
      />

      <TextField
        label="Phone number (optional)"
        value={phone}
        onChangeText={(value) => { setPhone(value); clearError('phone'); }}
        error={errors.phone}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        placeholder="+447911123456"
        returnKeyType="next"
        editable={!busy}
      />

      <TextField
        label="Password"
        value={password}
        onChangeText={(value) => { setPassword(value); clearError('password'); }}
        error={errors.password}
        secure
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="newPassword"
        autoComplete="new-password"
        returnKeyType="go"
        onSubmitEditing={submit}
        editable={!busy}
      />

      <PrimaryButton label="Create account" onPress={submit} busy={busy} />
      <LinkButton label="I already have an account" onPress={onLogin} />
      <LinkButton label="Use a phone code instead" onPress={onPhoneLogin} />
    </AuthFrame>
  );
}

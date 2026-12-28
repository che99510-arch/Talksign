import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import type { TokenStorage, Tokens } from './client';

const KEY = 'bridgetalk.session';

const nativeStorage: TokenStorage = {
  async read() {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  },
  async write(tokens) {
    await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
  },
  async clear() {
    await SecureStore.deleteItemAsync(KEY);
  },
};

const webStorage: TokenStorage = {
  async read() {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  },
  async write(tokens) {
    window.sessionStorage.setItem(KEY, JSON.stringify(tokens));
  },
  async clear() {
    window.sessionStorage.removeItem(KEY);
  },
};

export const secureTokenStorage: TokenStorage = Platform.OS === 'web' ? webStorage : nativeStorage;

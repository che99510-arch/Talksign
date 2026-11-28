export type Screen =
  | 'welcome'
  | 'phone'
  | 'otp'
  | 'profile-setup'
  | 'auth'
  | 'dashboard'
  | 'chat'
  | 'text'
  | 'video'
  | 'audio'
  | 'camera'
  | 'lesson'
  | 'settings'
  | 'newchat'
  | 'profile'
  | 'status';

export type Tab = 'chats' | 'learn' | 'calls' | 'me';

export type Person = {
  id: string;
  name: string;
  face: string;
  color: string;
  mode: string;
  last: string;
  time: string;
  unread?: number;
  online?: boolean;
  about?: string;
  phone?: string;
};

export type Message = {
  id: string;
  text: string;
  mine: boolean;
  time: string;
  status: 'sent' | 'delivered' | 'read';
  replyTo?: string;
  type: 'text' | 'voice' | 'image';
};

export type AuthMode = 'signin' | 'signup';

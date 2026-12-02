export type Screen =
  | 'welcome'
  | 'login'
  | 'register'
  | 'phone'
  | 'otp'
  | 'profile-setup'
  | 'onboarding'
  | 'dashboard'
  | 'chat'
  | 'text'
  | 'video'
  | 'audio'
  | 'camera'
  | 'lesson'
  | 'settings';

export type Tab = 'chats' | 'calls' | 'profile';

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

export type CommMode = 'deaf' | 'non_speaking' | 'hearing';

export type PreferredLanguage = 'en' | 'fr';

export type SignSystem = 'csl_asl' | 'lsf';

export type AccessibilitySettings = {
  caption_font_size: number;
  high_contrast: boolean;
  auto_play_sign_clips: boolean;
  aac_quick_phrases: string[];
};

export type TourStatus = 'pending' | 'completed' | 'skipped';

export type User = {
  id: number;
  email: string;
  phone_number: string | null;
  full_name: string;
  display_name: string;
  username: string | null;
  photo_url: string;
  profile_picture_url: string | null;
  comm_mode: CommMode | null;
  preferred_language: PreferredLanguage;
  sign_system: SignSystem;
  accessibility_settings: AccessibilitySettings;
  onboarding_completed: boolean;
  tour_status: TourStatus;
};

export type UserPatch = {
  full_name?: string;
  display_name?: string;
  username?: string | null;
  comm_mode?: CommMode;
  preferred_language?: PreferredLanguage;
  sign_system?: SignSystem;
  accessibility_settings?: Partial<AccessibilitySettings>;
  onboarding_completed?: boolean;
  tour_status?: TourStatus;
};

export type PickedPhoto = {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
};

export type TokenPair = {
  access: string;
  refresh: string;
};

export type AuthResponse = TokenPair & {
  user: User;
};

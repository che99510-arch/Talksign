export type CommMode = 'deaf' | 'non_speaking' | 'hearing';
export type PreferredLanguage = 'en' | 'fr';
export type SignSystem = 'csl_asl' | 'lsf';

export type AccessibilitySettings = {
  caption_font_size: number;
  high_contrast: boolean;
  auto_play_sign_clips: boolean;
  auto_speak_typed_messages: boolean;
  aac_quick_phrases: string[];
};

export type Profile = {
  id: number;
  email: string;
  full_name: string;
  display_name: string;
  username: string | null;
  discoverable: boolean;
  profile_picture_url: string | null;
  comm_mode: CommMode | null;
  preferred_language: PreferredLanguage;
  sign_system: SignSystem;
  accessibility_settings: Partial<AccessibilitySettings>;
  onboarding_completed: boolean;
  tour_status: 'pending' | 'completed' | 'skipped';
};

export type SessionPayload = {
  user: Profile;
  access: string;
  refresh: string;
};

export type RegisterInput = {
  email: string;
  password: string;
  full_name: string;
};

export type LoginInput = {
  email: string;
  password: string;
};

export type ProfilePatch = Partial<
  Pick<
    Profile,
    | 'full_name'
    | 'display_name'
    | 'username'
    | 'comm_mode'
    | 'preferred_language'
    | 'sign_system'
    | 'onboarding_completed'
    | 'discoverable'
    | 'accessibility_settings'
  >
>;

export type CallStatus = 'ringing' | 'active' | 'declined' | 'cancelled' | 'missed' | 'ended';
export type CallDirection = 'incoming' | 'outgoing';
export type CallMedia = 'audio' | 'video';

export type CallPeer = {
  id: number;
  display_name: string;
  comm_mode: CommMode | null;
  online: boolean;
};

export type CallRecord = {
  id: number;
  caller_id: number;
  callee_id: number;
  direction: CallDirection;
  media: CallMedia;
  status: CallStatus;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  peer: CallPeer;
};

export type MediaCredentials = {
  url: string;
  token: string;
  room: string;
};

export type ProfileSummary = {
  id: number;
  display_name: string;
  username: string | null;
  comm_mode: CommMode | null;
  profile_picture_url: string | null;
  online: boolean;
};

export type MessageKind = 'text' | 'aac_speech' | 'sign_video' | 'voice_note';

export type ChatMessage = {
  id: number;
  conversation_id: number;
  sender_id: number;
  mine: boolean;
  kind: MessageKind;
  body: string;
  media_url?: string | null;
  mime_type: string;
  byte_size: number | null;
  duration_ms: number | null;
  created_at: string;
};

export type GroupMember = ProfileSummary & { is_admin: boolean };

export type Conversation = {
  id: number;
  kind: 'direct' | 'group';
  title: string;
  participants: ProfileSummary[];
  members: GroupMember[];
  unread_count: number;
  last_message: ChatMessage | null;
  updated_at: string;
  created_at: string;
};

export type MessagePage = {
  results: ChatMessage[];
  next_before: number | null;
};

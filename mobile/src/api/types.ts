export type CommMode = 'deaf' | 'non_speaking' | 'hearing';
export type PreferredLanguage = 'en' | 'fr';
export type SignSystem = 'csl_asl' | 'lsf';

export type AccessibilitySettings = {
  caption_font_size: number;
  high_contrast: boolean;
  auto_play_sign_clips: boolean;
  auto_speak_typed_messages: boolean;
  aac_quick_phrases: string[];
  speech_voice: string;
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
  sign_contribution_consent: boolean | null;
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
    | 'sign_contribution_consent'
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

export type InterpreterStatus =
  | 'awaiting_consent'
  | 'queued'
  | 'connected'
  | 'declined'
  | 'cancelled'
  | 'closed';

export type InterpreterRequest = {
  id: number;
  call_id: number;
  status: InterpreterStatus;
  requested_by_id: number;
  created_at: string;
  responded_at: string | null;
  connected_at: string | null;
  closed_at: string | null;
};

export type CapabilityTier = 'verified' | 'human' | 'automatic' | 'unavailable';

export type Capability = {
  id: string;
  label: string;
  tier: CapabilityTier;
  available: boolean;
  summary: string;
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

export type GroupCallParticipant = { id: number; display_name: string };

export type GroupCall = {
  id: number;
  conversation_id: number;
  media: CallMedia;
  status: 'active' | 'ended';
  started_by_id: number;
  created_at: string;
  ended_at: string | null;
  max_participants: number;
  participants: GroupCallParticipant[];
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

export type MessageKind = 'text' | 'aac_speech' | 'sign_video' | 'voice_note' | 'poll' | 'system';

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
  reactions: MessageReaction[];
  reply_to_id: number | null;
  reply_to: ReplyPreview | null;
  poll: Poll | null;
  created_at: string;
};

export type MessageReaction = { user_id: number; emoji: string };

export type PollOption = { id: number; text: string };
// user_id is null for other voters in anonymous polls
export type PollVote = { user_id: number | null; option_id: number };
export type Poll = {
  id: number;
  question: string;
  allow_multiple: boolean;
  anonymous: boolean;
  closed: boolean;
  options: PollOption[];
  votes: PollVote[];
  voter_count: number;
};

export type ReplyPreview = { id: number; sender_id: number; kind: MessageKind; body: string };

export type GroupMember = ProfileSummary & { is_admin: boolean };

export type GroupSettings = {
  edit_info_admins_only: boolean;
  send_admins_only: boolean;
  add_admins_only: boolean;
  invite_admins_only: boolean;
  approve_new_members: boolean;
};

export type MuteDuration = '8h' | '1w' | 'always' | 'off';

export type Conversation = {
  id: number;
  kind: 'direct' | 'group';
  title: string;
  description: string;
  icon_url: string | null;
  created_by_id: number | null;
  settings: GroupSettings;
  is_admin: boolean;
  muted_until: string | null;
  disappearing_seconds: number | null;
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

export type JoinRequest = {
  user: ProfileSummary;
  created_at: string;
};

export type InvitePreview = {
  id: number;
  title: string;
  description: string;
  icon_url: string | null;
  member_count: number;
  approve_new_members: boolean;
  already_member: boolean;
};

export type InviteJoinResult = {
  status: 'joined' | 'member' | 'requested';
  conversation: Conversation | null;
};

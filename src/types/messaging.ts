export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';

export type ServerRole = 'owner' | 'administrator' | 'moderator' | 'member';

export type ThemeMode = 'dark' | 'light';

export interface RolePermissions {
  manageChannels: boolean;
  manageRoles: boolean;
  deleteAnyMessage: boolean;
  inviteMembers: boolean;
  kickMembers: boolean;
  manageServer: boolean;
}

export interface PrivacySettings {
  allowDirectMessagesFrom: 'everyone' | 'server_members';
  showOnlineStatus: boolean;
  sendReadReceipts: boolean;
}

export interface NotificationSettings {
  desktopEnabled: boolean;
  soundEnabled: boolean;
  mentionOnly: boolean;
  mutedConversationIds: string[];
}

export interface UserAccount {
  id: string;
  email: string;
  emailVerified: boolean;
  username: string;
  displayName: string;
  avatarUrl: string;
  avatarColor: string;
  statusMessage: string;
  bio: string;
  presence: PresenceStatus;
  lastActiveAt: number;
  passwordHash: string;
  passwordSalt: string;
  createdAt: number;
  privacy: PrivacySettings;
  notifications: NotificationSettings;
}

export interface PublicUserProfile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  avatarColor: string;
  statusMessage: string;
  bio: string;
  presence: PresenceStatus;
  lastActiveAt: number;
  emailVerified: boolean;
}

export interface MessageAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  isImage: boolean;
}

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  authorId: string;
  content: string;
  createdAt: number;
  editedAt?: number;
  deleted?: boolean;
  replyToId?: string;
  attachments: MessageAttachment[];
  reactions: MessageReaction[];
  deliveredTo: string[];
  readBy: string[];
}

export interface DirectConversation {
  id: string;
  type: 'dm' | 'group';
  name?: string;
  memberIds: string[];
  createdBy: string;
  createdAt: number;
  lastMessageAt: number;
  avatarColor?: string;
}

export interface ChannelCategory {
  id: string;
  serverId: string;
  name: string;
  position: number;
}

export interface ServerChannel {
  id: string;
  serverId: string;
  categoryId: string;
  name: string;
  topic: string;
  type: 'text' | 'voice';
  position: number;
  createdAt: number;
}

export interface ServerMember {
  userId: string;
  role: ServerRole;
  joinedAt: number;
}

export interface ServerInvite {
  code: string;
  serverId: string;
  createdBy: string;
  createdAt: number;
  expiresAt?: number;
  uses: number;
}

export interface CommunityServer {
  id: string;
  name: string;
  description: string;
  iconUrl: string;
  iconColor: string;
  ownerId: string;
  createdAt: number;
  members: ServerMember[];
  categories: ChannelCategory[];
  channels: ServerChannel[];
  rolePermissions: Record<ServerRole, RolePermissions>;
  invites: ServerInvite[];
}

export interface VerificationToken {
  userId: string;
  code: string;
  type: 'email_verify' | 'password_reset';
  createdAt: number;
  expiresAt: number;
}

export interface TypingState {
  conversationId: string;
  userId: string;
  expiresAt: number;
}

export interface MessagingStoreState {
  schemaVersion: number;
  users: UserAccount[];
  conversations: DirectConversation[];
  servers: CommunityServer[];
  messages: Record<string, ChatMessage[]>;
  verificationTokens: VerificationToken[];
  unreadCounts: Record<string, Record<string, number>>; // userId -> conversationId -> count
  sessionUserId: string | null;
  theme: ThemeMode;
  activeRateLimits: Record<string, number[]>; // userId -> recent send timestamps
}

export type ActiveDestination =
  | { mode: 'home'; conversationId: string | null }
  | { mode: 'server'; serverId: string; channelId: string | null };

export interface GlobalSearchResult {
  users: PublicUserProfile[];
  servers: CommunityServer[];
  channels: Array<{ server: CommunityServer; channel: ServerChannel }>;
  messages: Array<{
    message: ChatMessage;
    author: PublicUserProfile | undefined;
    contextLabel: string;
    destination: ActiveDestination;
  }>;
}

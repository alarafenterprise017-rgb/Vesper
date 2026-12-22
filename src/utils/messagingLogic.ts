import type {
  ChatMessage,
  CommunityServer,
  DirectConversation,
  GlobalSearchResult,
  MessageReaction,
  PublicUserProfile,
  RolePermissions,
  ServerRole,
  UserAccount,
} from '../types/messaging';

export const USERNAME_REGEX = /^[a-z0-9_.-]{3,24}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_ATTACHMENT_BYTES = 350 * 1024; // 350 KB cap for safe local persistence
export const RATE_LIMIT_WINDOW_MS = 10_000;
export const RATE_LIMIT_MAX_MESSAGES = 8;

export const DEFAULT_ROLE_PERMISSIONS: Record<ServerRole, RolePermissions> = {
  owner: {
    manageChannels: true,
    manageRoles: true,
    deleteAnyMessage: true,
    inviteMembers: true,
    kickMembers: true,
    manageServer: true,
  },
  administrator: {
    manageChannels: true,
    manageRoles: true,
    deleteAnyMessage: true,
    inviteMembers: true,
    kickMembers: true,
    manageServer: true,
  },
  moderator: {
    manageChannels: false,
    manageRoles: false,
    deleteAnyMessage: true,
    inviteMembers: true,
    kickMembers: true,
    manageServer: false,
  },
  member: {
    manageChannels: false,
    manageRoles: false,
    deleteAnyMessage: false,
    inviteMembers: true,
    kickMembers: false,
    manageServer: false,
  },
};

export const ROLE_RANK: Record<ServerRole, number> = {
  owner: 4,
  administrator: 3,
  moderator: 2,
  member: 1,
};

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '');
}

export function validateUsername(
  raw: string,
  existingUsers: Array<{ id: string; username: string }>,
  excludeUserId?: string
): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeUsername(raw);
  if (!normalized) {
    return { valid: false, normalized, error: 'Username is required.' };
  }
  if (normalized.length < 3 || normalized.length > 24) {
    return { valid: false, normalized, error: 'Username must be 3–24 characters.' };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use lowercase letters, numbers, dots, underscores, or hyphens only.',
    };
  }
  const taken = existingUsers.some(
    (u) => u.id !== excludeUserId && normalizeUsername(u.username) === normalized
  );
  if (taken) {
    return { valid: false, normalized, error: 'That username is already taken.' };
  }
  return { valid: true, normalized };
}

export function validateEmail(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || !EMAIL_REGEX.test(normalized)) {
    return { valid: false, normalized, error: 'Enter a valid email address.' };
  }
  return { valid: true, normalized };
}

export function validatePassword(raw: string): { valid: boolean; error?: string } {
  if (raw.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters.' };
  }
  if (!/[A-Za-z]/.test(raw) || !/\d/.test(raw)) {
    return { valid: false, error: 'Password must contain at least one letter and one number.' };
  }
  return { valid: true };
}

export function validateMessageContent(
  raw: string,
  hasAttachments: boolean
): { valid: boolean; trimmed: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed && !hasAttachments) {
    return { valid: false, trimmed, error: 'Message cannot be empty.' };
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, trimmed };
}

export function sanitizeChannelSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/')) return true;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return true;
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('data:application/pdf;base64,') ||
    trimmed.startsWith('data:text/plain;base64,')
  ) {
    return !trimmed.startsWith('data:image/svg+xml');
  }
  return false;
}

export function validateAttachment(file: {
  name: string;
  size: number;
  type: string;
}): { valid: boolean; error?: string } {
  if (file.size <= 0) {
    return { valid: false, error: 'File appears to be empty.' };
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return {
      valid: false,
      error: `File exceeds the local browser limit (${Math.round(MAX_ATTACHMENT_BYTES / 1024)} KB). Connect Firebase Storage for larger uploads.`,
    };
  }
  const blockedTypes = ['text/html', 'application/javascript', 'image/svg+xml'];
  if (blockedTypes.includes(file.type.toLowerCase())) {
    return { valid: false, error: 'HTML, SVG, and script files are blocked for security.' };
  }
  return { valid: true };
}

export function checkRateLimit(
  timestamps: number[],
  now: number,
  windowMs = RATE_LIMIT_WINDOW_MS,
  maxMessages = RATE_LIMIT_MAX_MESSAGES
): { allowed: boolean; nextTimestamps: number[]; retryAfterMs: number } {
  const recent = timestamps.filter((ts) => now - ts < windowMs);
  if (recent.length >= maxMessages) {
    const oldest = recent[0];
    return {
      allowed: false,
      nextTimestamps: recent,
      retryAfterMs: Math.max(0, windowMs - (now - oldest)),
    };
  }
  return {
    allowed: true,
    nextTimestamps: [...recent, now],
    retryAfterMs: 0,
  };
}

export function getMemberRole(server: CommunityServer, userId: string): ServerRole | null {
  if (server.ownerId === userId) return 'owner';
  const entry = server.members.find((m) => m.userId === userId);
  return entry ? entry.role : null;
}

export function hasServerPermission(
  server: CommunityServer,
  userId: string,
  permission: keyof RolePermissions
): boolean {
  const role = getMemberRole(server, userId);
  if (!role) return false;
  if (role === 'owner') return true;
  return Boolean(server.rolePermissions[role]?.[permission]);
}

export function canAssignRole(
  server: CommunityServer,
  actorId: string,
  targetUserId: string,
  newRole: ServerRole
): { allowed: boolean; reason?: string } {
  const actorRole = getMemberRole(server, actorId);
  const targetRole = getMemberRole(server, targetUserId);
  if (!actorRole || !targetRole) {
    return { allowed: false, reason: 'Member not found.' };
  }
  if (!hasServerPermission(server, actorId, 'manageRoles')) {
    return { allowed: false, reason: 'You do not have permission to manage roles.' };
  }
  if (targetRole === 'owner') {
    return { allowed: false, reason: 'The server owner role cannot be modified.' };
  }
  if (newRole === 'owner') {
    return { allowed: false, reason: 'Ownership transfer is not enabled in this dialog.' };
  }
  if (actorRole !== 'owner' && ROLE_RANK[actorRole] <= ROLE_RANK[targetRole]) {
    return { allowed: false, reason: 'You cannot change the role of a peer or higher rank.' };
  }
  if (actorRole !== 'owner' && ROLE_RANK[newRole] >= ROLE_RANK[actorRole]) {
    return { allowed: false, reason: 'You cannot assign a role equal to or above your own.' };
  }
  return { allowed: true };
}

export function toggleReaction(
  reactions: MessageReaction[],
  emoji: string,
  userId: string
): MessageReaction[] {
  const idx = reactions.findIndex((r) => r.emoji === emoji);
  if (idx === -1) {
    return [...reactions, { emoji, userIds: [userId] }];
  }
  const existing = reactions[idx];
  const hasReacted = existing.userIds.includes(userId);
  const updatedUserIds = hasReacted
    ? existing.userIds.filter((id) => id !== userId)
    : [...existing.userIds, userId];

  if (updatedUserIds.length === 0) {
    return reactions.filter((_, i) => i !== idx);
  }
  return reactions.map((r, i) => (i === idx ? { ...r, userIds: updatedUserIds } : r));
}

export function shouldGroupMessage(prev: ChatMessage | undefined, curr: ChatMessage): boolean {
  if (!prev) return false;
  if (prev.deleted || curr.deleted) return false;
  if (prev.authorId !== curr.authorId) return false;
  if (curr.replyToId) return false;
  const fiveMinutes = 5 * 60 * 1000;
  return curr.createdAt - prev.createdAt < fiveMinutes;
}

export function formatMessageTimestamp(timestamp: number): string {
  const d = new Date(timestamp);
  const now = new Date();
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return timeStr;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return `Yesterday ${timeStr}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${timeStr}`;
}

export function formatRelativeDateDivider(timestamp: number): string {
  const d = new Date(timestamp);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function generateInviteCode(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    const rand =
      typeof crypto !== 'undefined' && crypto.getRandomValues
        ? crypto.getRandomValues(new Uint32Array(1))[0]
        : Math.floor(Math.random() * 1_000_000);
    result += alphabet[rand % alphabet.length];
  }
  return result;
}

export function toPublicProfile(user: UserAccount): PublicUserProfile {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    avatarColor: user.avatarColor,
    statusMessage: user.statusMessage,
    bio: user.bio,
    presence: user.privacy.showOnlineStatus ? user.presence : 'offline',
    lastActiveAt: user.lastActiveAt,
    emailVerified: user.emailVerified,
  };
}

export function getConversationDisplayName(
  conv: DirectConversation,
  currentUserId: string,
  usersById: Map<string, PublicUserProfile>
): string {
  if (conv.type === 'group') {
    if (conv.name && conv.name.trim()) return conv.name.trim();
    return conv.memberIds
      .filter((id) => id !== currentUserId)
      .map((id) => usersById.get(id)?.displayName || 'Unknown')
      .join(', ');
  }
  const otherId = conv.memberIds.find((id) => id !== currentUserId) ?? currentUserId;
  return usersById.get(otherId)?.displayName || 'Direct Message';
}

export function runGlobalSearch(
  query: string,
  currentUserId: string,
  users: PublicUserProfile[],
  conversations: DirectConversation[],
  servers: CommunityServer[],
  messages: Record<string, ChatMessage[]>
): GlobalSearchResult {
  const q = query.trim().toLowerCase();
  const usersById = new Map(users.map((u) => [u.id, u]));

  const accessibleServers = servers.filter((s) => s.members.some((m) => m.userId === currentUserId));
  const accessibleConvs = conversations.filter((c) => c.memberIds.includes(currentUserId));

  if (!q) {
    return {
      users: users.filter((u) => u.id !== currentUserId).slice(0, 8),
      servers: accessibleServers,
      channels: [],
      messages: [],
    };
  }

  const matchedUsers = users.filter(
    (u) =>
      u.id !== currentUserId &&
      (u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.statusMessage.toLowerCase().includes(q))
  );

  const matchedServers = accessibleServers.filter(
    (s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
  );

  const matchedChannels: Array<{ server: CommunityServer; channel: CommunityServer['channels'][number] }> = [];
  for (const srv of accessibleServers) {
    for (const ch of srv.channels) {
      if (ch.name.toLowerCase().includes(q) || ch.topic.toLowerCase().includes(q)) {
        matchedChannels.push({ server: srv, channel: ch });
      }
    }
  }

  const matchedMessages: GlobalSearchResult['messages'] = [];

  for (const conv of accessibleConvs) {
    const convMsgs = messages[conv.id] ?? [];
    for (const msg of convMsgs) {
      if (!msg.deleted && msg.content.toLowerCase().includes(q)) {
        matchedMessages.push({
          message: msg,
          author: usersById.get(msg.authorId),
          contextLabel: getConversationDisplayName(conv, currentUserId, usersById),
          destination: { mode: 'home', conversationId: conv.id },
        });
      }
    }
  }

  for (const srv of accessibleServers) {
    for (const ch of srv.channels) {
      const chMsgs = messages[ch.id] ?? [];
      for (const msg of chMsgs) {
        if (!msg.deleted && msg.content.toLowerCase().includes(q)) {
          matchedMessages.push({
            message: msg,
            author: usersById.get(msg.authorId),
            contextLabel: `${srv.name} · #${ch.name}`,
            destination: { mode: 'server', serverId: srv.id, channelId: ch.id },
          });
        }
      }
    }
  }

  matchedMessages.sort((a, b) => b.message.createdAt - a.message.createdAt);

  return {
    users: matchedUsers,
    servers: matchedServers,
    channels: matchedChannels,
    messages: matchedMessages.slice(0, 40),
  };
}

export function totalUnreadCount(userUnreadMap: Record<string, number> | undefined): number {
  if (!userUnreadMap) return 0;
  return Object.values(userUnreadMap).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
}

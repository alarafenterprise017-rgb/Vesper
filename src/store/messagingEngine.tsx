import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  ActiveDestination,
  ChatMessage,
  CommunityServer,
  DirectConversation,
  MessageAttachment,
  MessagingStoreState,
  NotificationSettings,
  PresenceStatus,
  PrivacySettings,
  PublicUserProfile,
  RolePermissions,
  ServerRole,
  ThemeMode,
  TypingState,
  UserAccount,
} from '../types/messaging';
import { buildInitialSeedState } from '../data/seedData';
import { createSaltHex, generateId, generateNumericCode, hashPassword } from '../utils/crypto';
import {
  DEFAULT_ROLE_PERMISSIONS,
  canAssignRole,
  checkRateLimit,
  generateInviteCode,
  getMemberRole,
  hasServerPermission,
  isSafeMediaUrl,
  sanitizeChannelSlug,
  toPublicProfile,
  toggleReaction,
  validateEmail,
  validateMessageContent,
  validatePassword,
  validateUsername,
} from '../utils/messagingLogic';

const STORAGE_KEY = 'vesper_workspace_state_v1';
const BROADCAST_CHANNEL = 'vesper_realtime_v1';
const AVATAR_PALETTE = ['#5b6df6', '#0f766e', '#b45309', '#be123c', '#0369a1', '#4338ca', '#475569'];

type BroadcastEvent =
  | { type: 'STATE_SYNC'; senderTabId: string }
  | { type: 'TYPING'; senderTabId: string; conversationId: string; userId: string; isTyping: boolean }
  | { type: 'PRESENCE'; senderTabId: string; userId: string; presence: PresenceStatus; lastActiveAt: number };

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface MessagingContextValue {
  ready: boolean;
  state: MessagingStoreState | null;
  currentUser: UserAccount | null;
  publicUsers: PublicUserProfile[];
  usersById: Map<string, PublicUserProfile>;
  typingByConversation: Record<string, string[]>;
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;

  // Auth
  signUp: (input: {
    email: string;
    password: string;
    username: string;
    displayName: string;
  }) => Promise<ActionResult<{ verificationCode: string }>>;
  signIn: (emailOrUsername: string, password: string) => Promise<ActionResult>;
  signOut: () => void;
  requestEmailVerification: () => ActionResult<{ code: string }>;
  confirmEmailVerification: (code: string) => ActionResult;
  requestPasswordReset: (email: string) => ActionResult<{ code: string; email: string }>;
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<ActionResult>;

  // Profile & Settings
  updateProfile: (patch: {
    displayName?: string;
    username?: string;
    bio?: string;
    statusMessage?: string;
    avatarUrl?: string;
    presence?: PresenceStatus;
  }) => ActionResult;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<ActionResult>;
  updateEmail: (newEmail: string, password: string) => Promise<ActionResult<{ verificationCode: string }>>;
  updatePrivacy: (patch: Partial<PrivacySettings>) => void;
  updateNotifications: (patch: Partial<NotificationSettings>) => void;
  toggleMuteConversation: (conversationId: string) => void;

  // Messaging
  sendMessage: (input: {
    conversationId: string;
    content: string;
    replyToId?: string;
    attachments?: MessageAttachment[];
  }) => ActionResult<ChatMessage>;
  editMessage: (conversationId: string, messageId: string, content: string) => ActionResult;
  deleteMessage: (conversationId: string, messageId: string, serverId?: string) => ActionResult;
  reactToMessage: (conversationId: string, messageId: string, emoji: string) => void;
  markConversationRead: (conversationId: string) => void;
  emitTyping: (conversationId: string, isTyping: boolean) => void;
  openOrCreateDM: (targetUserId: string) => ActionResult<DirectConversation>;
  createGroupConversation: (name: string, memberIds: string[]) => ActionResult<DirectConversation>;

  // Servers & Channels
  createServer: (input: {
    name: string;
    description: string;
    iconUrl?: string;
    iconColor?: string;
  }) => ActionResult<CommunityServer>;
  updateServer: (serverId: string, patch: { name?: string; description?: string; iconUrl?: string }) => ActionResult;
  leaveServer: (serverId: string) => ActionResult;
  deleteServer: (serverId: string) => ActionResult;
  createInvite: (serverId: string) => ActionResult<string>;
  joinServerByInvite: (code: string) => ActionResult<CommunityServer>;
  inviteUserToServer: (serverId: string, userId: string) => ActionResult;
  createCategory: (serverId: string, name: string) => ActionResult;
  createChannel: (input: {
    serverId: string;
    categoryId: string;
    name: string;
    topic: string;
    type: 'text' | 'voice';
  }) => ActionResult<string>;
  updateChannel: (serverId: string, channelId: string, patch: { name?: string; topic?: string }) => ActionResult;
  deleteChannel: (serverId: string, channelId: string) => ActionResult;
  assignMemberRole: (serverId: string, targetUserId: string, newRole: ServerRole) => ActionResult;
  kickMember: (serverId: string, targetUserId: string) => ActionResult;
  updateRolePermission: (
    serverId: string,
    role: Exclude<ServerRole, 'owner'>,
    permission: keyof RolePermissions,
    value: boolean
  ) => ActionResult;

  // Navigation helpers
  activeDestination: ActiveDestination;
  setActiveDestination: (dest: ActiveDestination) => void;
  resetLocalWorkspace: () => Promise<void>;
}

const MessagingContext = createContext<MessagingContextValue | null>(null);

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore audio context autoplay errors
  }
}

function readStoredState(): MessagingStoreState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MessagingStoreState;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredState(next: MessagingStoreState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function MessagingProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<MessagingStoreState | null>(null);
  const [typingMap, setTypingMap] = useState<Record<string, TypingState[]>>({});
  const [activeDestination, setActiveDestination] = useState<ActiveDestination>({
    mode: 'server',
    serverId: 'srv_atlas',
    channelId: 'ch_atlas_general',
  });

  const tabIdRef = useRef<string>(generateId('tab'));
  const channelRef = useRef<BroadcastChannel | null>(null);
  const stateRef = useRef<MessagingStoreState | null>(null);
  const activeDestRef = useRef<ActiveDestination>(activeDestination);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    activeDestRef.current = activeDestination;
  }, [activeDestination]);

  // Apply theme class cleanly to <html>
  const theme: ThemeMode = state?.theme ?? 'dark';
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const broadcast = useCallback((event: BroadcastEvent) => {
    try {
      channelRef.current?.postMessage(event);
    } catch {
      // Ignore if BroadcastChannel unsupported
    }
  }, []);

  const commit = useCallback(
    (updater: (prev: MessagingStoreState) => MessagingStoreState): MessagingStoreState | null => {
      const prev = stateRef.current;
      if (!prev) return null;
      const next = updater(prev);
      stateRef.current = next;
      writeStoredState(next);
      setState(next);
      broadcast({ type: 'STATE_SYNC', senderTabId: tabIdRef.current });
      return next;
    },
    [broadcast]
  );

  // Initial load / seed
  useEffect(() => {
    let cancelled = false;
    async function init() {
      let existing = readStoredState();
      if (!existing) {
        existing = await buildInitialSeedState();
        writeStoredState(existing);
      }
      if (!cancelled) {
        stateRef.current = existing;
        setState(existing);
        setReady(true);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab real-time sync via BroadcastChannel + storage fallback
  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL);
      channelRef.current = bc;
      bc.onmessage = (ev: MessageEvent<BroadcastEvent>) => {
        const data = ev.data;
        if (!data || data.senderTabId === tabIdRef.current) return;

        if (data.type === 'STATE_SYNC') {
          const fresh = readStoredState();
          if (fresh) {
            const currentSessionId = stateRef.current?.sessionUserId ?? null;
            const prevMessages = stateRef.current?.messages ?? {};
            // Detect incoming message for notification/sound
            if (currentSessionId) {
              const user = fresh.users.find((u) => u.id === currentSessionId);
              if (user) {
                for (const [convId, list] of Object.entries(fresh.messages)) {
                  const oldLen = prevMessages[convId]?.length ?? 0;
                  if (list.length > oldLen) {
                    const newest = list[list.length - 1];
                    const muted = user.notifications.mutedConversationIds.includes(convId);
                    if (newest && newest.authorId !== currentSessionId && !muted) {
                      const dest = activeDestRef.current;
                      const isViewing =
                        (dest.mode === 'home' && dest.conversationId === convId) ||
                        (dest.mode === 'server' && dest.channelId === convId);
                      if (!isViewing || document.hidden) {
                        if (user.notifications.soundEnabled) playSoftChime();
                        if (
                          user.notifications.desktopEnabled &&
                          typeof Notification !== 'undefined' &&
                          Notification.permission === 'granted'
                        ) {
                          const author = fresh.users.find((u) => u.id === newest.authorId);
                          new Notification(author?.displayName || 'New message', {
                            body: newest.content || 'Sent an attachment',
                          });
                        }
                      }
                    }
                  }
                }
              }
            }
            // Keep each tab's independent session unless explicitly signed out
            const merged = { ...fresh, sessionUserId: currentSessionId };
            stateRef.current = merged;
            setState(merged);
          }
        } else if (data.type === 'TYPING') {
          setTypingMap((prev) => {
            const current = prev[data.conversationId] ?? [];
            const filtered = current.filter((t) => t.userId !== data.userId && t.expiresAt > Date.now());
            const nextList = data.isTyping
              ? [
                  ...filtered,
                  {
                    conversationId: data.conversationId,
                    userId: data.userId,
                    expiresAt: Date.now() + 4000,
                  },
                ]
              : filtered;
            return { ...prev, [data.conversationId]: nextList };
          });
        } else if (data.type === 'PRESENCE') {
          setState((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              users: prev.users.map((u) =>
                u.id === data.userId
                  ? { ...u, presence: data.presence, lastActiveAt: data.lastActiveAt }
                  : u
              ),
            };
          });
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        const fresh = readStoredState();
        if (fresh) {
          const currentSessionId = stateRef.current?.sessionUserId ?? null;
          const merged = { ...fresh, sessionUserId: currentSessionId };
          stateRef.current = merged;
          setState(merged);
        }
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      channelRef.current?.close();
      channelRef.current = null;
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Expire stale typing indicators
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTypingMap((prev) => {
        let changed = false;
        const next: Record<string, TypingState[]> = {};
        for (const [key, list] of Object.entries(prev)) {
          const alive = list.filter((t) => t.expiresAt > now);
          if (alive.length !== list.length) changed = true;
          if (alive.length > 0) next[key] = alive;
        }
        return changed ? next : prev;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, []);

  const currentUser = useMemo(() => {
    if (!state?.sessionUserId) return null;
    return state.users.find((u) => u.id === state.sessionUserId) ?? null;
  }, [state]);

  const publicUsers = useMemo(() => (state ? state.users.map(toPublicProfile) : []), [state]);

  const usersById = useMemo(
    () => new Map(publicUsers.map((u) => [u.id, u])),
    [publicUsers]
  );

  const typingByConversation = useMemo(() => {
    const out: Record<string, string[]> = {};
    const now = Date.now();
    for (const [convId, list] of Object.entries(typingMap)) {
      const names = list
        .filter((t) => t.expiresAt > now && t.userId !== currentUser?.id)
        .map((t) => usersById.get(t.userId)?.displayName || 'Someone');
      if (names.length > 0) out[convId] = Array.from(new Set(names));
    }
    return out;
  }, [typingMap, currentUser?.id, usersById]);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      commit((prev) => ({ ...prev, theme: mode }));
    },
    [commit]
  );

  const toggleTheme = useCallback(() => {
    commit((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, [commit]);

  // --- AUTH ---
  const signUp: MessagingContextValue['signUp'] = useCallback(
    async ({ email, password, username, displayName }) => {
      const snap = stateRef.current;
      if (!snap) return { ok: false, error: 'Workspace is still initializing.' };

      const emailCheck = validateEmail(email);
      if (!emailCheck.valid) return { ok: false, error: emailCheck.error };

      if (snap.users.some((u) => u.email.toLowerCase() === emailCheck.normalized)) {
        return { ok: false, error: 'An account with this email already exists.' };
      }

      const usernameCheck = validateUsername(username, snap.users);
      if (!usernameCheck.valid) return { ok: false, error: usernameCheck.error };

      const passCheck = validatePassword(password);
      if (!passCheck.valid) return { ok: false, error: passCheck.error };

      const cleanDisplay = displayName.trim() || usernameCheck.normalized;
      if (cleanDisplay.length < 2 || cleanDisplay.length > 40) {
        return { ok: false, error: 'Display name must be 2–40 characters.' };
      }

      const salt = createSaltHex();
      const passwordHash = await hashPassword(password, salt);
      const userId = generateId('u');
      const code = generateNumericCode(6);
      const now = Date.now();
      const color = AVATAR_PALETTE[snap.users.length % AVATAR_PALETTE.length];

      const newUser: UserAccount = {
        id: userId,
        email: emailCheck.normalized,
        emailVerified: false,
        username: usernameCheck.normalized,
        displayName: cleanDisplay,
        avatarUrl: '',
        avatarColor: color,
        statusMessage: 'New to Vesper',
        bio: '',
        presence: 'online',
        lastActiveAt: now,
        passwordHash,
        passwordSalt: salt,
        createdAt: now,
        privacy: {
          allowDirectMessagesFrom: 'everyone',
          showOnlineStatus: true,
          sendReadReceipts: true,
        },
        notifications: {
          desktopEnabled: false,
          soundEnabled: true,
          mentionOnly: false,
          mutedConversationIds: [],
        },
      };

      commit((prev) => ({
        ...prev,
        sessionUserId: userId,
        users: [...prev.users, newUser],
        servers: prev.servers.map((s) =>
          s.id === 'srv_atlas'
            ? { ...s, members: [...s.members, { userId, role: 'member', joinedAt: now }] }
            : s
        ),
        verificationTokens: [
          ...prev.verificationTokens.filter((t) => !(t.userId === userId && t.type === 'email_verify')),
          { userId, code, type: 'email_verify', createdAt: now, expiresAt: now + 30 * 60_000 },
        ],
      }));

      setActiveDestination({ mode: 'server', serverId: 'srv_atlas', channelId: 'ch_atlas_general' });
      return { ok: true, data: { verificationCode: code } };
    },
    [commit]
  );

  const signIn: MessagingContextValue['signIn'] = useCallback(
    async (emailOrUsername, password) => {
      const snap = stateRef.current;
      if (!snap) return { ok: false, error: 'Workspace is still initializing.' };
      const needle = emailOrUsername.trim().toLowerCase().replace(/^@/, '');
      if (!needle || !password) {
        return { ok: false, error: 'Enter your email/username and password.' };
      }
      const user = snap.users.find(
        (u) => u.email.toLowerCase() === needle || u.username.toLowerCase() === needle
      );
      if (!user) return { ok: false, error: 'No account found with those credentials.' };
      const candidateHash = await hashPassword(password, user.passwordSalt);
      if (candidateHash !== user.passwordHash) {
        return { ok: false, error: 'Incorrect password. Please try again.' };
      }

      const now = Date.now();
      commit((prev) => ({
        ...prev,
        sessionUserId: user.id,
        users: prev.users.map((u) =>
          u.id === user.id ? { ...u, presence: u.presence === 'offline' ? 'online' : u.presence, lastActiveAt: now } : u
        ),
      }));
      broadcast({ type: 'PRESENCE', senderTabId: tabIdRef.current, userId: user.id, presence: 'online', lastActiveAt: now });
      return { ok: true };
    },
    [commit, broadcast]
  );

  const signOut = useCallback(() => {
    const uid = stateRef.current?.sessionUserId;
    if (uid) {
      broadcast({ type: 'PRESENCE', senderTabId: tabIdRef.current, userId: uid, presence: 'offline', lastActiveAt: Date.now() });
    }
    commit((prev) => ({ ...prev, sessionUserId: null }));
  }, [commit, broadcast]);

  const requestEmailVerification: MessagingContextValue['requestEmailVerification'] = useCallback(() => {
    const uid = stateRef.current?.sessionUserId;
    if (!uid) return { ok: false, error: 'You must be signed in.' };
    const code = generateNumericCode(6);
    const now = Date.now();
    commit((prev) => ({
      ...prev,
      verificationTokens: [
        ...prev.verificationTokens.filter((t) => !(t.userId === uid && t.type === 'email_verify')),
        { userId: uid, code, type: 'email_verify', createdAt: now, expiresAt: now + 30 * 60_000 },
      ],
    }));
    return { ok: true, data: { code } };
  }, [commit]);

  const confirmEmailVerification: MessagingContextValue['confirmEmailVerification'] = useCallback(
    (code) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'You must be signed in.' };
      const token = snap.verificationTokens.find(
        (t) => t.userId === uid && t.type === 'email_verify' && t.code === code.trim()
      );
      if (!token) return { ok: false, error: 'Invalid verification code.' };
      if (token.expiresAt < Date.now()) return { ok: false, error: 'Verification code expired. Request a new one.' };
      commit((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === uid ? { ...u, emailVerified: true } : u)),
        verificationTokens: prev.verificationTokens.filter((t) => !(t.userId === uid && t.type === 'email_verify')),
      }));
      return { ok: true };
    },
    [commit]
  );

  const requestPasswordReset: MessagingContextValue['requestPasswordReset'] = useCallback(
    (email) => {
      const snap = stateRef.current;
      if (!snap) return { ok: false, error: 'Workspace unavailable.' };
      const check = validateEmail(email);
      if (!check.valid) return { ok: false, error: check.error };
      const user = snap.users.find((u) => u.email.toLowerCase() === check.normalized);
      if (!user) return { ok: false, error: 'No account found for that email address.' };
      const code = generateNumericCode(6);
      const now = Date.now();
      commit((prev) => ({
        ...prev,
        verificationTokens: [
          ...prev.verificationTokens.filter((t) => !(t.userId === user.id && t.type === 'password_reset')),
          { userId: user.id, code, type: 'password_reset', createdAt: now, expiresAt: now + 15 * 60_000 },
        ],
      }));
      return { ok: true, data: { code, email: check.normalized } };
    },
    [commit]
  );

  const confirmPasswordReset: MessagingContextValue['confirmPasswordReset'] = useCallback(
    async (email, code, newPassword) => {
      const snap = stateRef.current;
      if (!snap) return { ok: false, error: 'Workspace unavailable.' };
      const user = snap.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!user) return { ok: false, error: 'Account not found.' };
      const token = snap.verificationTokens.find(
        (t) => t.userId === user.id && t.type === 'password_reset' && t.code === code.trim()
      );
      if (!token) return { ok: false, error: 'Invalid reset code.' };
      if (token.expiresAt < Date.now()) return { ok: false, error: 'Reset code expired.' };
      const passCheck = validatePassword(newPassword);
      if (!passCheck.valid) return { ok: false, error: passCheck.error };

      const salt = createSaltHex();
      const passwordHash = await hashPassword(newPassword, salt);
      commit((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === user.id ? { ...u, passwordHash, passwordSalt: salt } : u)),
        verificationTokens: prev.verificationTokens.filter((t) => !(t.userId === user.id && t.type === 'password_reset')),
      }));
      return { ok: true };
    },
    [commit]
  );

  // --- PROFILE & SETTINGS ---
  const updateProfile: MessagingContextValue['updateProfile'] = useCallback(
    (patch) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'Sign in required.' };

      let nextUsername: string | undefined;
      if (patch.username !== undefined) {
        const uCheck = validateUsername(patch.username, snap.users, uid);
        if (!uCheck.valid) return { ok: false, error: uCheck.error };
        nextUsername = uCheck.normalized;
      }

      if (patch.avatarUrl && !isSafeMediaUrl(patch.avatarUrl)) {
        return { ok: false, error: 'Avatar URL must use HTTPS, a local asset, or a valid image upload.' };
      }

      if (patch.displayName !== undefined) {
        const clean = patch.displayName.trim();
        if (clean.length < 2 || clean.length > 40) {
          return { ok: false, error: 'Display name must be 2–40 characters.' };
        }
      }

      commit((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === uid
            ? {
                ...u,
                username: nextUsername ?? u.username,
                displayName: patch.displayName !== undefined ? patch.displayName.trim() : u.displayName,
                bio: patch.bio !== undefined ? patch.bio.trim().slice(0, 200) : u.bio,
                statusMessage: patch.statusMessage !== undefined ? patch.statusMessage.trim().slice(0, 80) : u.statusMessage,
                avatarUrl: patch.avatarUrl !== undefined ? patch.avatarUrl : u.avatarUrl,
                presence: patch.presence ?? u.presence,
                lastActiveAt: Date.now(),
              }
            : u
        ),
      }));

      if (patch.presence) {
        broadcast({
          type: 'PRESENCE',
          senderTabId: tabIdRef.current,
          userId: uid,
          presence: patch.presence,
          lastActiveAt: Date.now(),
        });
      }
      return { ok: true };
    },
    [commit, broadcast]
  );

  const updatePassword: MessagingContextValue['updatePassword'] = useCallback(
    async (currentPassword, newPassword) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const user = snap?.users.find((u) => u.id === uid);
      if (!user) return { ok: false, error: 'Sign in required.' };

      const currHash = await hashPassword(currentPassword, user.passwordSalt);
      if (currHash !== user.passwordHash) return { ok: false, error: 'Current password is incorrect.' };
      const passCheck = validatePassword(newPassword);
      if (!passCheck.valid) return { ok: false, error: passCheck.error };

      const salt = createSaltHex();
      const passwordHash = await hashPassword(newPassword, salt);
      commit((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === user.id ? { ...u, passwordHash, passwordSalt: salt } : u)),
      }));
      return { ok: true };
    },
    [commit]
  );

  const updateEmail: MessagingContextValue['updateEmail'] = useCallback(
    async (newEmail, password) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const user = snap?.users.find((u) => u.id === uid);
      if (!snap || !user) return { ok: false, error: 'Sign in required.' };
      const currHash = await hashPassword(password, user.passwordSalt);
      if (currHash !== user.passwordHash) return { ok: false, error: 'Password verification failed.' };
      const check = validateEmail(newEmail);
      if (!check.valid) return { ok: false, error: check.error };
      if (snap.users.some((u) => u.id !== user.id && u.email.toLowerCase() === check.normalized)) {
        return { ok: false, error: 'Email address is already in use.' };
      }

      const code = generateNumericCode(6);
      const now = Date.now();
      commit((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === user.id ? { ...u, email: check.normalized, emailVerified: false } : u
        ),
        verificationTokens: [
          ...prev.verificationTokens.filter((t) => !(t.userId === user.id && t.type === 'email_verify')),
          { userId: user.id, code, type: 'email_verify', createdAt: now, expiresAt: now + 30 * 60_000 },
        ],
      }));
      return { ok: true, data: { verificationCode: code } };
    },
    [commit]
  );

  const updatePrivacy = useCallback(
    (patch: Partial<PrivacySettings>) => {
      const uid = stateRef.current?.sessionUserId;
      if (!uid) return;
      commit((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === uid ? { ...u, privacy: { ...u.privacy, ...patch } } : u)),
      }));
    },
    [commit]
  );

  const updateNotifications = useCallback(
    (patch: Partial<NotificationSettings>) => {
      const uid = stateRef.current?.sessionUserId;
      if (!uid) return;
      commit((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === uid ? { ...u, notifications: { ...u.notifications, ...patch } } : u
        ),
      }));
    },
    [commit]
  );

  const toggleMuteConversation = useCallback(
    (conversationId: string) => {
      const uid = stateRef.current?.sessionUserId;
      if (!uid) return;
      commit((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id !== uid) return u;
          const exists = u.notifications.mutedConversationIds.includes(conversationId);
          return {
            ...u,
            notifications: {
              ...u.notifications,
              mutedConversationIds: exists
                ? u.notifications.mutedConversationIds.filter((id) => id !== conversationId)
                : [...u.notifications.mutedConversationIds, conversationId],
            },
          };
        }),
      }));
    },
    [commit]
  );

  // --- MESSAGING ---
  const sendMessage: MessagingContextValue['sendMessage'] = useCallback(
    ({ conversationId, content, replyToId, attachments = [] }) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'You must be signed in.' };

      const contentCheck = validateMessageContent(content, attachments.length > 0);
      if (!contentCheck.valid) return { ok: false, error: contentCheck.error };

      for (const att of attachments) {
        if (!isSafeMediaUrl(att.url)) {
          return { ok: false, error: 'Blocked unsafe attachment URL.' };
        }
      }

      const now = Date.now();
      const rate = checkRateLimit(snap.activeRateLimits[uid] ?? [], now);
      if (!rate.allowed) {
        return {
          ok: false,
          error: `Slow down slightly — try again in ${Math.ceil(rate.retryAfterMs / 1000)}s.`,
        };
      }

      // Authorization check: user must belong to conversation or server
      const directConv = snap.conversations.find((c) => c.id === conversationId);
      let memberIds: string[] = [];
      if (directConv) {
        if (!directConv.memberIds.includes(uid)) {
          return { ok: false, error: 'You are not a member of this conversation.' };
        }
        memberIds = directConv.memberIds;
      } else {
        const server = snap.servers.find((s) => s.channels.some((ch) => ch.id === conversationId));
        if (!server || !server.members.some((m) => m.userId === uid)) {
          return { ok: false, error: 'You do not have access to this channel.' };
        }
        memberIds = server.members.map((m) => m.userId);
      }

      const newMsg: ChatMessage = {
        id: generateId('msg'),
        conversationId,
        authorId: uid,
        content: contentCheck.trimmed,
        createdAt: now,
        replyToId,
        attachments,
        reactions: [],
        deliveredTo: memberIds,
        readBy: [uid],
      };

      const saved = commit((prev) => {
        const nextUnreads = { ...prev.unreadCounts };
        for (const memberId of memberIds) {
          if (memberId === uid) continue;
          const prevMap = nextUnreads[memberId] ?? {};
          nextUnreads[memberId] = {
            ...prevMap,
            [conversationId]: (prevMap[conversationId] ?? 0) + 1,
          };
        }
        return {
          ...prev,
          activeRateLimits: { ...prev.activeRateLimits, [uid]: rate.nextTimestamps },
          conversations: prev.conversations.map((c) =>
            c.id === conversationId ? { ...c, lastMessageAt: now } : c
          ),
          messages: {
            ...prev.messages,
            [conversationId]: [...(prev.messages[conversationId] ?? []), newMsg],
          },
          unreadCounts: nextUnreads,
        };
      });

      if (!saved) {
        return { ok: false, error: 'Could not save message. Browser storage may be full.' };
      }
      return { ok: true, data: newMsg };
    },
    [commit]
  );

  const editMessage: MessagingContextValue['editMessage'] = useCallback(
    (conversationId, messageId, content) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'Sign in required.' };
      const msg = snap.messages[conversationId]?.find((m) => m.id === messageId);
      if (!msg) return { ok: false, error: 'Message not found.' };
      if (msg.authorId !== uid) return { ok: false, error: 'You can only edit your own messages.' };
      const check = validateMessageContent(content, msg.attachments.length > 0);
      if (!check.valid) return { ok: false, error: check.error };

      commit((prev) => ({
        ...prev,
        messages: {
          ...prev.messages,
          [conversationId]: (prev.messages[conversationId] ?? []).map((m) =>
            m.id === messageId ? { ...m, content: check.trimmed, editedAt: Date.now() } : m
          ),
        },
      }));
      return { ok: true };
    },
    [commit]
  );

  const deleteMessage: MessagingContextValue['deleteMessage'] = useCallback(
    (conversationId, messageId, serverId) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'Sign in required.' };
      const msg = snap.messages[conversationId]?.find((m) => m.id === messageId);
      if (!msg) return { ok: false, error: 'Message not found.' };

      let allowed = msg.authorId === uid;
      if (!allowed && serverId) {
        const srv = snap.servers.find((s) => s.id === serverId);
        if (srv && hasServerPermission(srv, uid, 'deleteAnyMessage')) allowed = true;
      }
      if (!allowed) return { ok: false, error: 'You do not have permission to delete this message.' };

      commit((prev) => ({
        ...prev,
        messages: {
          ...prev.messages,
          [conversationId]: (prev.messages[conversationId] ?? []).map((m) =>
            m.id === messageId
              ? { ...m, content: '', deleted: true, attachments: [], reactions: [], editedAt: Date.now() }
              : m
          ),
        },
      }));
      return { ok: true };
    },
    [commit]
  );

  const reactToMessage = useCallback(
    (conversationId: string, messageId: string, emoji: string) => {
      const uid = stateRef.current?.sessionUserId;
      if (!uid) return;
      commit((prev) => ({
        ...prev,
        messages: {
          ...prev.messages,
          [conversationId]: (prev.messages[conversationId] ?? []).map((m) =>
            m.id === messageId ? { ...m, reactions: toggleReaction(m.reactions, emoji, uid) } : m
          ),
        },
      }));
    },
    [commit]
  );

  const markConversationRead = useCallback(
    (conversationId: string) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return;
      const user = snap.users.find((u) => u.id === uid);
      const hasUnread = (snap.unreadCounts[uid]?.[conversationId] ?? 0) > 0;
      const msgs = snap.messages[conversationId] ?? [];
      const needsReceipt =
        Boolean(user?.privacy.sendReadReceipts) &&
        msgs.some((m) => !m.readBy.includes(uid) && m.authorId !== uid);

      if (!hasUnread && !needsReceipt) return;

      commit((prev) => {
        const prevUserUnread = prev.unreadCounts[uid] ?? {};
        const nextUserUnread = { ...prevUserUnread };
        delete nextUserUnread[conversationId];
        return {
          ...prev,
          unreadCounts: { ...prev.unreadCounts, [uid]: nextUserUnread },
          messages: needsReceipt
            ? {
                ...prev.messages,
                [conversationId]: (prev.messages[conversationId] ?? []).map((m) =>
                  m.readBy.includes(uid) ? m : { ...m, readBy: [...m.readBy, uid] }
                ),
              }
            : prev.messages,
        };
      });
    },
    [commit]
  );

  const emitTyping = useCallback(
    (conversationId: string, isTyping: boolean) => {
      const uid = stateRef.current?.sessionUserId;
      if (!uid) return;
      broadcast({
        type: 'TYPING',
        senderTabId: tabIdRef.current,
        conversationId,
        userId: uid,
        isTyping,
      });
    },
    [broadcast]
  );

  const openOrCreateDM: MessagingContextValue['openOrCreateDM'] = useCallback(
    (targetUserId) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'Sign in required.' };
      if (targetUserId === uid) return { ok: false, error: 'Pick another user to start a conversation.' };

      const target = snap.users.find((u) => u.id === targetUserId);
      if (!target) return { ok: false, error: 'User not found.' };

      if (target.privacy.allowDirectMessagesFrom === 'server_members') {
        const sharesServer = snap.servers.some(
          (s) =>
            s.members.some((m) => m.userId === uid) &&
            s.members.some((m) => m.userId === targetUserId)
        );
        if (!sharesServer) {
          return { ok: false, error: 'This user only accepts direct messages from shared server members.' };
        }
      }

      const existing = snap.conversations.find(
        (c) =>
          c.type === 'dm' &&
          c.memberIds.length === 2 &&
          c.memberIds.includes(uid) &&
          c.memberIds.includes(targetUserId)
      );
      if (existing) {
        setActiveDestination({ mode: 'home', conversationId: existing.id });
        return { ok: true, data: existing };
      }

      const conv: DirectConversation = {
        id: generateId('dm'),
        type: 'dm',
        memberIds: [uid, targetUserId],
        createdBy: uid,
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
      };
      commit((prev) => ({
        ...prev,
        conversations: [conv, ...prev.conversations],
        messages: { ...prev.messages, [conv.id]: [] },
      }));
      setActiveDestination({ mode: 'home', conversationId: conv.id });
      return { ok: true, data: conv };
    },
    [commit]
  );

  const createGroupConversation: MessagingContextValue['createGroupConversation'] = useCallback(
    (name, memberIds) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'Sign in required.' };
      const uniqueMembers = Array.from(new Set([uid, ...memberIds]));
      if (uniqueMembers.length < 3) {
        return { ok: false, error: 'Select at least 2 other members for a group chat.' };
      }
      const cleanName = name.trim().slice(0, 48);
      if (!cleanName) return { ok: false, error: 'Enter a group conversation name.' };
      const conv: DirectConversation = {
        id: generateId('grp'),
        type: 'group',
        name: cleanName,
        memberIds: uniqueMembers,
        createdBy: uid,
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        avatarColor: AVATAR_PALETTE[snap.conversations.length % AVATAR_PALETTE.length],
      };
      commit((prev) => ({
        ...prev,
        conversations: [conv, ...prev.conversations],
        messages: { ...prev.messages, [conv.id]: [] },
      }));
      setActiveDestination({ mode: 'home', conversationId: conv.id });
      return { ok: true, data: conv };
    },
    [commit]
  );

  // --- SERVERS & CHANNELS ---
  const createServer: MessagingContextValue['createServer'] = useCallback(
    ({ name, description, iconUrl = '', iconColor = '#5b6df6' }) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'Sign in required.' };
      const cleanName = name.trim();
      if (cleanName.length < 2 || cleanName.length > 40) {
        return { ok: false, error: 'Server name must be 2–40 characters.' };
      }
      if (iconUrl && !isSafeMediaUrl(iconUrl)) {
        return { ok: false, error: 'Invalid server icon image.' };
      }

      const now = Date.now();
      const serverId = generateId('srv');
      const catId = generateId('cat');
      const chId = generateId('ch');

      const server: CommunityServer = {
        id: serverId,
        name: cleanName,
        description: description.trim().slice(0, 160),
        iconUrl,
        iconColor,
        ownerId: uid,
        createdAt: now,
        members: [{ userId: uid, role: 'owner', joinedAt: now }],
        categories: [{ id: catId, serverId, name: 'General', position: 0 }],
        channels: [
          {
            id: chId,
            serverId,
            categoryId: catId,
            name: 'general',
            topic: `Welcome to ${cleanName}.`,
            type: 'text',
            position: 0,
            createdAt: now,
          },
        ],
        rolePermissions: structuredClone(DEFAULT_ROLE_PERMISSIONS),
        invites: [
          {
            code: generateInviteCode(8),
            serverId,
            createdBy: uid,
            createdAt: now,
            uses: 0,
          },
        ],
      };

      commit((prev) => ({
        ...prev,
        servers: [...prev.servers, server],
        messages: { ...prev.messages, [chId]: [] },
      }));
      setActiveDestination({ mode: 'server', serverId, channelId: chId });
      return { ok: true, data: server };
    },
    [commit]
  );

  const updateServer: MessagingContextValue['updateServer'] = useCallback(
    (serverId, patch) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (!hasServerPermission(srv, uid, 'manageServer')) {
        return { ok: false, error: 'You do not have permission to edit this server.' };
      }
      if (patch.iconUrl && !isSafeMediaUrl(patch.iconUrl)) {
        return { ok: false, error: 'Invalid image URL.' };
      }
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId
            ? {
                ...s,
                name: patch.name !== undefined ? patch.name.trim().slice(0, 40) : s.name,
                description: patch.description !== undefined ? patch.description.trim().slice(0, 160) : s.description,
                iconUrl: patch.iconUrl !== undefined ? patch.iconUrl : s.iconUrl,
              }
            : s
        ),
      }));
      return { ok: true };
    },
    [commit]
  );

  const leaveServer: MessagingContextValue['leaveServer'] = useCallback(
    (serverId) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (srv.ownerId === uid) {
        return { ok: false, error: 'Owners cannot leave without deleting the server first.' };
      }
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId ? { ...s, members: s.members.filter((m) => m.userId !== uid) } : s
        ),
      }));
      setActiveDestination({ mode: 'home', conversationId: null });
      return { ok: true };
    },
    [commit]
  );

  const deleteServer: MessagingContextValue['deleteServer'] = useCallback(
    (serverId) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (srv.ownerId !== uid) {
        return { ok: false, error: 'Only the server owner can delete this server.' };
      }
      commit((prev) => {
        const nextMessages = { ...prev.messages };
        for (const ch of srv.channels) delete nextMessages[ch.id];
        return {
          ...prev,
          servers: prev.servers.filter((s) => s.id !== serverId),
          messages: nextMessages,
        };
      });
      setActiveDestination({ mode: 'home', conversationId: null });
      return { ok: true };
    },
    [commit]
  );

  const createInvite: MessagingContextValue['createInvite'] = useCallback(
    (serverId) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (!hasServerPermission(srv, uid, 'inviteMembers')) {
        return { ok: false, error: 'You do not have permission to create invites.' };
      }
      const code = generateInviteCode(8);
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId
            ? {
                ...s,
                invites: [
                  { code, serverId, createdBy: uid, createdAt: Date.now(), uses: 0 },
                  ...s.invites,
                ],
              }
            : s
        ),
      }));
      return { ok: true, data: code };
    },
    [commit]
  );

  const joinServerByInvite: MessagingContextValue['joinServerByInvite'] = useCallback(
    (rawCode) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      if (!snap || !uid) return { ok: false, error: 'Sign in required.' };
      // Accept full invite URLs like .../invite/ATLAS2026 or bare codes
      const cleaned = rawCode
        .trim()
        .replace(/^.*\/invite\//i, '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase();
      if (!cleaned) return { ok: false, error: 'Enter a valid invite code or link.' };

      const srv = snap.servers.find((s) => s.invites.some((i) => i.code.toUpperCase() === cleaned));
      if (!srv) return { ok: false, error: 'Invite code not found or expired.' };

      const alreadyMember = srv.members.some((m) => m.userId === uid);
      if (!alreadyMember) {
        commit((prev) => ({
          ...prev,
          servers: prev.servers.map((s) =>
            s.id === srv.id
              ? {
                  ...s,
                  members: [...s.members, { userId: uid, role: 'member', joinedAt: Date.now() }],
                  invites: s.invites.map((i) =>
                    i.code.toUpperCase() === cleaned ? { ...i, uses: i.uses + 1 } : i
                  ),
                }
              : s
          ),
        }));
      }
      const firstText = srv.channels.find((c) => c.type === 'text') ?? srv.channels[0];
      setActiveDestination({ mode: 'server', serverId: srv.id, channelId: firstText?.id ?? null });
      return { ok: true, data: srv };
    },
    [commit]
  );

  const inviteUserToServer: MessagingContextValue['inviteUserToServer'] = useCallback(
    (serverId, userId) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (!hasServerPermission(srv, uid, 'inviteMembers')) {
        return { ok: false, error: 'You do not have permission to invite users.' };
      }
      if (srv.members.some((m) => m.userId === userId)) {
        return { ok: false, error: 'User is already a member of this server.' };
      }
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId
            ? { ...s, members: [...s.members, { userId, role: 'member', joinedAt: Date.now() }] }
            : s
        ),
      }));
      return { ok: true };
    },
    [commit]
  );

  const createCategory: MessagingContextValue['createCategory'] = useCallback(
    (serverId, name) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (!hasServerPermission(srv, uid, 'manageChannels')) {
        return { ok: false, error: 'You do not have permission to create categories.' };
      }
      const clean = name.trim().slice(0, 32);
      if (!clean) return { ok: false, error: 'Category name is required.' };
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId
            ? {
                ...s,
                categories: [
                  ...s.categories,
                  { id: generateId('cat'), serverId, name: clean, position: s.categories.length },
                ],
              }
            : s
        ),
      }));
      return { ok: true };
    },
    [commit]
  );

  const createChannel: MessagingContextValue['createChannel'] = useCallback(
    ({ serverId, categoryId, name, topic, type }) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (!hasServerPermission(srv, uid, 'manageChannels')) {
        return { ok: false, error: 'You do not have permission to create channels.' };
      }
      const slug = sanitizeChannelSlug(name);
      if (!slug) return { ok: false, error: 'Enter a valid channel name.' };
      if (srv.channels.some((ch) => ch.name === slug)) {
        return { ok: false, error: `Channel #${slug} already exists.` };
      }
      const targetCat = categoryId || srv.categories[0]?.id || '';
      const chId = generateId('ch');
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId
            ? {
                ...s,
                channels: [
                  ...s.channels,
                  {
                    id: chId,
                    serverId,
                    categoryId: targetCat,
                    name: slug,
                    topic: topic.trim().slice(0, 140),
                    type,
                    position: s.channels.filter((c) => c.categoryId === targetCat).length,
                    createdAt: Date.now(),
                  },
                ],
              }
            : s
        ),
        messages: { ...prev.messages, [chId]: [] },
      }));
      setActiveDestination({ mode: 'server', serverId, channelId: chId });
      return { ok: true, data: chId };
    },
    [commit]
  );

  const updateChannel: MessagingContextValue['updateChannel'] = useCallback(
    (serverId, channelId, patch) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (!hasServerPermission(srv, uid, 'manageChannels')) {
        return { ok: false, error: 'You do not have permission to edit channels.' };
      }
      const nextSlug = patch.name !== undefined ? sanitizeChannelSlug(patch.name) : undefined;
      if (patch.name !== undefined && !nextSlug) return { ok: false, error: 'Enter a valid channel name.' };

      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId
            ? {
                ...s,
                channels: s.channels.map((ch) =>
                  ch.id === channelId
                    ? {
                        ...ch,
                        name: nextSlug ?? ch.name,
                        topic: patch.topic !== undefined ? patch.topic.trim().slice(0, 140) : ch.topic,
                      }
                    : ch
                ),
              }
            : s
        ),
      }));
      return { ok: true };
    },
    [commit]
  );

  const deleteChannel: MessagingContextValue['deleteChannel'] = useCallback(
    (serverId, channelId) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (!hasServerPermission(srv, uid, 'manageChannels')) {
        return { ok: false, error: 'You do not have permission to delete channels.' };
      }
      if (srv.channels.length <= 1) {
        return { ok: false, error: 'A server must keep at least one channel.' };
      }
      const remaining = srv.channels.filter((c) => c.id !== channelId);
      commit((prev) => {
        const nextMessages = { ...prev.messages };
        delete nextMessages[channelId];
        return {
          ...prev,
          servers: prev.servers.map((s) => (s.id === serverId ? { ...s, channels: remaining } : s)),
          messages: nextMessages,
        };
      });
      if (activeDestRef.current.mode === 'server' && activeDestRef.current.channelId === channelId) {
        setActiveDestination({ mode: 'server', serverId, channelId: remaining[0]?.id ?? null });
      }
      return { ok: true };
    },
    [commit]
  );

  const assignMemberRole: MessagingContextValue['assignMemberRole'] = useCallback(
    (serverId, targetUserId, newRole) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      const check = canAssignRole(srv, uid, targetUserId, newRole);
      if (!check.allowed) return { ok: false, error: check.reason };
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId
            ? {
                ...s,
                members: s.members.map((m) => (m.userId === targetUserId ? { ...m, role: newRole } : m)),
              }
            : s
        ),
      }));
      return { ok: true };
    },
    [commit]
  );

  const kickMember: MessagingContextValue['kickMember'] = useCallback(
    (serverId, targetUserId) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (!hasServerPermission(srv, uid, 'kickMembers')) {
        return { ok: false, error: 'You do not have permission to remove members.' };
      }
      if (srv.ownerId === targetUserId) {
        return { ok: false, error: 'Cannot remove the server owner.' };
      }
      const actorRole = getMemberRole(srv, uid);
      const targetRole = getMemberRole(srv, targetUserId);
      if (!actorRole || !targetRole) return { ok: false, error: 'Member not found.' };
      if (actorRole !== 'owner' && actorRole === targetRole) {
        return { ok: false, error: 'Cannot remove a member with the same rank.' };
      }
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId ? { ...s, members: s.members.filter((m) => m.userId !== targetUserId) } : s
        ),
      }));
      return { ok: true };
    },
    [commit]
  );

  const updateRolePermission: MessagingContextValue['updateRolePermission'] = useCallback(
    (serverId, role, permission, value) => {
      const snap = stateRef.current;
      const uid = snap?.sessionUserId;
      const srv = snap?.servers.find((s) => s.id === serverId);
      if (!srv || !uid) return { ok: false, error: 'Server not found.' };
      if (srv.ownerId !== uid) {
        return { ok: false, error: 'Only the server owner can change role permissions.' };
      }
      commit((prev) => ({
        ...prev,
        servers: prev.servers.map((s) =>
          s.id === serverId
            ? {
                ...s,
                rolePermissions: {
                  ...s.rolePermissions,
                  [role]: { ...s.rolePermissions[role], [permission]: value },
                },
              }
            : s
        ),
      }));
      return { ok: true };
    },
    [commit]
  );

  const resetLocalWorkspace = useCallback(async () => {
    const fresh = await buildInitialSeedState();
    writeStoredState(fresh);
    stateRef.current = fresh;
    setState(fresh);
    setActiveDestination({ mode: 'server', serverId: 'srv_atlas', channelId: 'ch_atlas_general' });
    broadcast({ type: 'STATE_SYNC', senderTabId: tabIdRef.current });
  }, [broadcast]);

  const value: MessagingContextValue = {
    ready,
    state,
    currentUser,
    publicUsers,
    usersById,
    typingByConversation,
    theme,
    setTheme,
    toggleTheme,
    signUp,
    signIn,
    signOut,
    requestEmailVerification,
    confirmEmailVerification,
    requestPasswordReset,
    confirmPasswordReset,
    updateProfile,
    updatePassword,
    updateEmail,
    updatePrivacy,
    updateNotifications,
    toggleMuteConversation,
    sendMessage,
    editMessage,
    deleteMessage,
    reactToMessage,
    markConversationRead,
    emitTyping,
    openOrCreateDM,
    createGroupConversation,
    createServer,
    updateServer,
    leaveServer,
    deleteServer,
    createInvite,
    joinServerByInvite,
    inviteUserToServer,
    createCategory,
    createChannel,
    updateChannel,
    deleteChannel,
    assignMemberRole,
    kickMember,
    updateRolePermission,
    activeDestination,
    setActiveDestination,
    resetLocalWorkspace,
  };

  return <MessagingContext.Provider value={value}>{children}</MessagingContext.Provider>;
}

export function useMessaging() {
  const ctx = useContext(MessagingContext);
  if (!ctx) throw new Error('useMessaging must be used within MessagingProvider');
  return ctx;
}

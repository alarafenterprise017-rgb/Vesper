import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ROLE_PERMISSIONS,
  canAssignRole,
  checkRateLimit,
  hasServerPermission,
  isSafeMediaUrl,
  runGlobalSearch,
  sanitizeChannelSlug,
  shouldGroupMessage,
  toggleReaction,
  totalUnreadCount,
  validateAttachment,
  validateEmail,
  validateMessageContent,
  validatePassword,
  validateUsername,
} from './messagingLogic';
import type { ChatMessage, CommunityServer, DirectConversation, PublicUserProfile } from '../types/messaging';

test('validateUsername enforces format and uniqueness', () => {
  const existing = [{ id: 'u1', username: 'maya_lin' }];
  assert.equal(validateUsername('maya_lin', existing).valid, false);
  assert.equal(validateUsername('@MAYA_LIN', existing).valid, false);
  assert.equal(validateUsername('maya_lin', existing, 'u1').valid, true);
  assert.equal(validateUsername('ab', existing).valid, false);
  assert.equal(validateUsername('bad user!', existing).valid, false);
  assert.equal(validateUsername('devon.b', existing).valid, true);
});

test('validateEmail and validatePassword reject weak inputs', () => {
  assert.equal(validateEmail('not-an-email').valid, false);
  assert.equal(validateEmail('User@Example.COM').normalized, 'user@example.com');
  assert.equal(validatePassword('short1').valid, false);
  assert.equal(validatePassword('allletters').valid, false);
  assert.equal(validatePassword('Vesper2026').valid, true);
});

test('validateMessageContent and checkRateLimit protect against empty and spam input', () => {
  assert.equal(validateMessageContent('   ', false).valid, false);
  assert.equal(validateMessageContent('', true).valid, true);
  assert.equal(validateMessageContent('x'.repeat(2001), false).valid, false);

  const now = 100_000;
  const full = Array.from({ length: 8 }, (_, i) => now - i * 500);
  const blocked = checkRateLimit(full, now);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterMs > 0);

  const old = Array.from({ length: 8 }, (_, i) => now - 12_000 - i * 500);
  const allowed = checkRateLimit(old, now);
  assert.equal(allowed.allowed, true);
});

test('isSafeMediaUrl and validateAttachment block unsafe payloads', () => {
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeMediaUrl('data:image/png;base64,abc'), true);
  assert.equal(isSafeMediaUrl('/src/assets/images/avatar.jpg'), true);

  assert.equal(validateAttachment({ name: 'hack.html', size: 100, type: 'text/html' }).valid, false);
  assert.equal(validateAttachment({ name: 'huge.png', size: 500_000, type: 'image/png' }).valid, false);
  assert.equal(validateAttachment({ name: 'shot.png', size: 120_000, type: 'image/png' }).valid, true);
});

test('role permissions and role assignment hierarchy work strictly', () => {
  const server: CommunityServer = {
    id: 's1',
    name: 'Test Server',
    description: '',
    iconUrl: '',
    iconColor: '#5b6df6',
    ownerId: 'u_owner',
    createdAt: 1,
    members: [
      { userId: 'u_owner', role: 'owner', joinedAt: 1 },
      { userId: 'u_admin', role: 'administrator', joinedAt: 1 },
      { userId: 'u_mod', role: 'moderator', joinedAt: 1 },
      { userId: 'u_member', role: 'member', joinedAt: 1 },
    ],
    categories: [],
    channels: [],
    rolePermissions: structuredClone(DEFAULT_ROLE_PERMISSIONS),
    invites: [],
  };

  assert.equal(hasServerPermission(server, 'u_owner', 'manageChannels'), true);
  assert.equal(hasServerPermission(server, 'u_admin', 'manageChannels'), true);
  assert.equal(hasServerPermission(server, 'u_mod', 'manageChannels'), false);
  assert.equal(hasServerPermission(server, 'u_mod', 'deleteAnyMessage'), true);
  assert.equal(hasServerPermission(server, 'u_member', 'deleteAnyMessage'), false);

  assert.equal(canAssignRole(server, 'u_owner', 'u_member', 'moderator').allowed, true);
  assert.equal(canAssignRole(server, 'u_admin', 'u_owner', 'member').allowed, false);
  assert.equal(canAssignRole(server, 'u_admin', 'u_member', 'administrator').allowed, false);
  assert.equal(canAssignRole(server, 'u_admin', 'u_member', 'moderator').allowed, true);
  assert.equal(canAssignRole(server, 'u_mod', 'u_member', 'moderator').allowed, false);
});

test('toggleReaction adds, increments, and removes cleanly', () => {
  let reactions = toggleReaction([], '🔥', 'u1');
  assert.deepEqual(reactions, [{ emoji: '🔥', userIds: ['u1'] }]);
  reactions = toggleReaction(reactions, '🔥', 'u2');
  assert.deepEqual(reactions, [{ emoji: '🔥', userIds: ['u1', 'u2'] }]);
  reactions = toggleReaction(reactions, '🔥', 'u1');
  assert.deepEqual(reactions, [{ emoji: '🔥', userIds: ['u2'] }]);
  reactions = toggleReaction(reactions, '🔥', 'u2');
  assert.deepEqual(reactions, []);
});

test('shouldGroupMessage and sanitizeChannelSlug behave predictably', () => {
  const m1: ChatMessage = {
    id: 'm1',
    conversationId: 'c1',
    authorId: 'u1',
    content: 'hi',
    createdAt: 100_000,
    attachments: [],
    reactions: [],
    deliveredTo: [],
    readBy: [],
  };
  const m2: ChatMessage = { ...m1, id: 'm2', createdAt: 150_000 };
  const m3: ChatMessage = { ...m1, id: 'm3', createdAt: 500_000 };
  assert.equal(shouldGroupMessage(m1, m2), true);
  assert.equal(shouldGroupMessage(m1, m3), false);
  assert.equal(shouldGroupMessage(m1, { ...m2, replyToId: 'm1' }), false);

  assert.equal(sanitizeChannelSlug('  Design Reviews! 2026  '), 'design-reviews-2026');
  assert.equal(totalUnreadCount({ a: 2, b: 3, c: 0 }), 5);
});

test('runGlobalSearch respects user access boundaries', () => {
  const users: PublicUserProfile[] = [
    {
      id: 'u1',
      username: 'maya',
      displayName: 'Maya',
      avatarUrl: '',
      avatarColor: '#5b6df6',
      statusMessage: '',
      bio: '',
      presence: 'online',
      lastActiveAt: 1,
      emailVerified: true,
    },
    {
      id: 'u2',
      username: 'marcus',
      displayName: 'Marcus',
      avatarUrl: '',
      avatarColor: '#22c55e',
      statusMessage: 'Shipping',
      bio: '',
      presence: 'online',
      lastActiveAt: 1,
      emailVerified: true,
    },
  ];
  const convs: DirectConversation[] = [
    { id: 'c_ok', type: 'dm', memberIds: ['u1', 'u2'], createdBy: 'u1', createdAt: 1, lastMessageAt: 1 },
    { id: 'c_secret', type: 'dm', memberIds: ['u2', 'u3'], createdBy: 'u2', createdAt: 1, lastMessageAt: 1 },
  ];
  const messages: Record<string, ChatMessage[]> = {
    c_ok: [
      {
        id: 'm1',
        conversationId: 'c_ok',
        authorId: 'u2',
        content: 'Launch checklist ready',
        createdAt: 10,
        attachments: [],
        reactions: [],
        deliveredTo: ['u1'],
        readBy: [],
      },
    ],
    c_secret: [
      {
        id: 'm2',
        conversationId: 'c_secret',
        authorId: 'u2',
        content: 'Launch secret token',
        createdAt: 20,
        attachments: [],
        reactions: [],
        deliveredTo: [],
        readBy: [],
      },
    ],
  };

  const results = runGlobalSearch('launch', 'u1', users, convs, [], messages);
  assert.equal(results.messages.length, 1);
  assert.equal(results.messages[0].message.id, 'm1');
});

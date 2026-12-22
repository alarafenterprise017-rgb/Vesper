import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CornerUpLeft,
  Download,
  FileText,
  Hash,
  Menu,
  Paperclip,
  Pencil,
  Search,
  Send,
  Smile,
  Trash2,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { useMessaging } from '../store/messagingEngine';
import type {
  ChatMessage,
  CommunityServer,
  DirectConversation,
  MessageAttachment,
  ServerChannel,
} from '../types/messaging';
import {
  formatFileSize,
  formatMessageTimestamp,
  formatRelativeDateDivider,
  getConversationDisplayName,
  hasServerPermission,
  shouldGroupMessage,
  validateAttachment,
} from '../utils/messagingLogic';
import { generateId } from '../utils/crypto';
import { Avatar, PRESENCE_LABELS } from './Avatar';

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '😂', '👀', '🎉', '✅', '🚀'];

interface ChatViewProps {
  server?: CommunityServer | null;
  channel?: ServerChannel | null;
  conversation?: DirectConversation | null;
  showMemberList: boolean;
  onToggleMemberList: () => void;
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  onOpenVoicePanel: () => void;
  pendingVerifyCode: string | null;
  onClearVerifyCode: () => void;
}

export function ChatView({
  server,
  channel,
  conversation,
  showMemberList,
  onToggleMemberList,
  onOpenMobileMenu,
  onOpenSearch,
  onOpenVoicePanel,
  pendingVerifyCode,
  onClearVerifyCode,
}: ChatViewProps) {
  const {
    state,
    currentUser,
    usersById,
    typingByConversation,
    sendMessage,
    editMessage,
    deleteMessage,
    reactToMessage,
    markConversationRead,
    emitTyping,
    toggleMuteConversation,
    confirmEmailVerification,
    requestEmailVerification,
  } = useMessaging();

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [emojiMenuMsgId, setEmojiMenuMsgId] = useState<string | null>(null);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyStatus, setVerifyStatus] = useState<string | null>(null);
  const [localVerifyCode, setLocalVerifyCode] = useState<string | null>(pendingVerifyCode);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const conversationId = channel?.id ?? conversation?.id ?? null;
  const messages = useMemo(
    () => (conversationId && state ? state.messages[conversationId] ?? [] : []),
    [conversationId, state]
  );

  useEffect(() => {
    setLocalVerifyCode(pendingVerifyCode);
  }, [pendingVerifyCode]);

  useEffect(() => {
    if (conversationId) {
      markConversationRead(conversationId);
      setReplyTo(null);
      setEditingId(null);
      setEmojiMenuMsgId(null);
      setErrorBanner(null);
    }
  }, [conversationId, messages.length, markConversationRead]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversationId, messages.length]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  if (!state || !currentUser) return null;

  const isMuted = conversationId
    ? currentUser.notifications.mutedConversationIds.includes(conversationId)
    : false;

  const canDeleteOthers = server
    ? hasServerPermission(server, currentUser.id, 'deleteAnyMessage')
    : false;

  const headerTitle = channel
    ? channel.name
    : conversation
    ? getConversationDisplayName(conversation, currentUser.id, usersById)
    : 'Select a conversation';

  const headerSubtitle = channel
    ? channel.topic || `Channel in ${server?.name ?? ''}`
    : conversation?.type === 'group'
    ? `${conversation.memberIds.length} members`
    : conversation
    ? (() => {
        const otherId = conversation.memberIds.find((id) => id !== currentUser.id);
        const other = otherId ? usersById.get(otherId) : undefined;
        return other
          ? `@${other.username} · ${PRESENCE_LABELS[other.presence]}`
          : '';
      })()
    : '';

  const typers = conversationId ? typingByConversation[conversationId] ?? [] : [];

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!conversationId) return;
    emitTyping(conversationId, val.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      emitTyping(conversationId, false);
    }, 2500);
  };

  const handleSend = () => {
    if (!conversationId) return;
    setErrorBanner(null);
    const res = sendMessage({
      conversationId,
      content: draft,
      replyToId: replyTo?.id,
      attachments,
    });
    if (!res.ok) {
      setErrorBanner(res.error || 'Could not send message.');
      return;
    }
    setDraft('');
    setReplyTo(null);
    setAttachments([]);
    emitTyping(conversationId, false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorBanner(null);
    const check = validateAttachment({ name: file.name, size: file.size, type: file.type });
    if (!check.valid) {
      setErrorBanner(check.error || 'File rejected.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') return;
      setAttachments((prev) => [
        ...prev,
        {
          id: generateId('att'),
          name: file.name,
          type: file.type || 'application/octet-stream',
          size: file.size,
          url: dataUrl,
          isImage: file.type.startsWith('image/'),
        },
      ]);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEdit = () => {
    if (!conversationId || !editingId) return;
    const res = editMessage(conversationId, editingId, editingText);
    if (!res.ok) {
      setErrorBanner(res.error || 'Could not save edit.');
      return;
    }
    setEditingId(null);
    setEditingText('');
  };

  const handleVerifySubmit = () => {
    setVerifyStatus(null);
    const res = confirmEmailVerification(verifyInput);
    if (!res.ok) {
      setVerifyStatus(res.error || 'Invalid code.');
      return;
    }
    setVerifyInput('');
    setLocalVerifyCode(null);
    onClearVerifyCode();
  };

  // Empty state if nothing selected
  if (!conversationId) {
    return (
      <main className="flex-1 h-full bg-white dark:bg-[#1d2028] flex flex-col">
        <header className="h-14 px-4 border-b border-slate-200 dark:border-[#242834] flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252934]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Vesper
          </span>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Select a channel or conversation
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
            Pick a server channel from the left or start a direct message to begin chatting in real time.
          </p>
        </div>
      </main>
    );
  }

  // If voice channel is selected, show voice/video readiness view inside the main pane
  if (channel?.type === 'voice') {
    return (
      <main className="flex-1 h-full bg-white dark:bg-[#1d2028] flex flex-col">
        <header className="h-14 px-4 border-b border-slate-200 dark:border-[#242834] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252934]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Volume2 className="h-5 w-5 text-slate-500 dark:text-slate-400 shrink-0" />
            <h1 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              {channel.name}
            </h1>
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate">
              · Voice room architecture
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenVoicePanel}
            className="px-3 py-1.5 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
          >
            Open Media Tester
          </button>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <div className="h-14 w-14 rounded-2xl bg-slate-100 dark:bg-[#252934] flex items-center justify-center text-slate-600 dark:text-slate-300 mb-4">
            <Volume2 className="h-7 w-7" />
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            #{channel.name} requires WebRTC signaling
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
            Multi-user voice rooms are not yet connected because Firebase signaling (or a dedicated WebSocket signaling server) is not configured. You can test your real local microphone, camera, and screen share hardware in the Media Tester.
          </p>
          <button
            type="button"
            onClick={onOpenVoicePanel}
            className="mt-5 px-4 py-2 rounded-lg bg-[#4656e0] hover:bg-[#3947c7] dark:bg-[#5b6df6] dark:hover:bg-[#4b5be0] text-white text-sm font-semibold transition-colors"
          >
            Inspect Local Devices & Architecture
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 min-w-0 h-full bg-white dark:bg-[#1d2028] flex flex-col">
      {/* Header */}
      <header className="h-14 px-4 border-b border-slate-200 dark:border-[#242834] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252934]"
          >
            <Menu className="h-5 w-5" />
          </button>
          {channel ? (
            <Hash className="h-5 w-5 text-slate-400 dark:text-slate-500 shrink-0" />
          ) : conversation?.type === 'group' ? (
            <Users className="h-5 w-5 text-slate-400 dark:text-slate-500 shrink-0" />
          ) : null}
          <h1 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
            {headerTitle}
          </h1>
          {headerSubtitle && (
            <span className="hidden lg:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
              · {headerSubtitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenVoicePanel}
            title="Voice & Video (signaling not configured)"
            aria-label="Voice and video media tester"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934] transition-colors"
          >
            <Video className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => toggleMuteConversation(conversationId)}
            title={isMuted ? 'Unmute conversation' : 'Mute conversation'}
            aria-label={isMuted ? 'Unmute conversation' : 'Mute conversation'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934] transition-colors"
          >
            {isMuted ? <BellOff className="h-4 w-4 text-amber-500" /> : <Bell className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            title="Search users, channels, and messages"
            aria-label="Search messages and users"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934] transition-colors"
          >
            <Search className="h-4 w-4" />
          </button>
          {(server || conversation?.type === 'group') && (
            <button
              type="button"
              onClick={onToggleMemberList}
              title={showMemberList ? 'Hide member list' : 'Show member list'}
              aria-label={showMemberList ? 'Hide member list' : 'Show member list'}
              className={`p-2 rounded-lg transition-colors ${
                showMemberList
                  ? 'bg-slate-100 text-slate-900 dark:bg-[#252934] dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934]'
              }`}
            >
              <Users className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Email verification banner (real local verification flow) */}
      {!currentUser.emailVerified && (
        <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-amber-900 dark:text-amber-200">
            Verify <span className="font-semibold">{currentUser.email}</span>.
            {localVerifyCode && (
              <span className="ml-2">
                Local code: <span className="font-mono font-bold tracking-wider">{localVerifyCode}</span>
              </span>
            )}
            {verifyStatus && <span className="ml-2 text-rose-600 dark:text-rose-300 font-medium">{verifyStatus}</span>}
          </div>
          <div className="flex items-center gap-2">
            {!localVerifyCode && (
              <button
                type="button"
                onClick={() => {
                  const res = requestEmailVerification();
                  if (res.ok && res.data) setLocalVerifyCode(res.data.code);
                }}
                className="font-semibold text-amber-800 dark:text-amber-300 underline"
              >
                Get code
              </button>
            )}
            <input
              type="text"
              value={verifyInput}
              onChange={(e) => setVerifyInput(e.target.value)}
              placeholder="6-digit code"
              aria-label="Email verification code"
              className="w-24 rounded-md border border-amber-300 bg-white dark:border-amber-800 dark:bg-[#111318] px-2 py-1 text-xs font-mono text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleVerifySubmit}
              className="px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold"
            >
              Verify
            </button>
          </div>
        </div>
      )}

      {/* Message stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-1">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-start justify-end pb-8">
            <div className="h-14 w-14 rounded-2xl bg-slate-100 dark:bg-[#252934] flex items-center justify-center text-slate-600 dark:text-slate-300 mb-3">
              {channel ? <Hash className="h-7 w-7" /> : <Users className="h-7 w-7" />}
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {channel ? `Welcome to #${channel.name}` : headerTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {channel?.topic || 'This is the beginning of your conversation history.'}
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : undefined;
            const grouped = shouldGroupMessage(prev, msg);
            const author = usersById.get(msg.authorId);
            const isMine = msg.authorId === currentUser.id;
            const replied = msg.replyToId
              ? messages.find((m) => m.id === msg.replyToId)
              : undefined;
            const replyAuthor = replied ? usersById.get(replied.authorId) : undefined;
            const showDateDivider =
              !prev ||
              new Date(prev.createdAt).toDateString() !== new Date(msg.createdAt).toDateString();

            const otherReaders = msg.readBy.filter((id) => id !== currentUser.id);
            const isReadByOther = isMine && otherReaders.length > 0;

            return (
              <div key={msg.id}>
                {showDateDivider && (
                  <div className="my-5 flex items-center gap-3">
                    <div className="flex-1 h-px bg-slate-200 dark:bg-[#2c3140]" />
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {formatRelativeDateDivider(msg.createdAt)}
                    </span>
                    <div className="flex-1 h-px bg-slate-200 dark:bg-[#2c3140]" />
                  </div>
                )}

                <div
                  className={`group relative rounded-lg px-2 py-1 hover:bg-slate-50 dark:hover:bg-[#232732] transition-colors ${
                    grouped ? 'mt-0.5' : 'mt-3 pt-1.5'
                  }`}
                >
                  {/* Reply reference */}
                  {replied && !msg.deleted && (
                    <div className="mb-1 pl-12 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                      <CornerUpLeft className="h-3 w-3 shrink-0" />
                      <span className="font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                        {replyAuthor?.displayName || 'User'}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {replied.deleted ? 'Original message deleted' : replied.content || 'Attachment'}
                      </span>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    {grouped ? (
                      <span className="w-10 shrink-0 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 text-right opacity-0 group-hover:opacity-100 pt-1">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    ) : (
                      <Avatar
                        name={author?.displayName || 'User'}
                        src={author?.avatarUrl}
                        color={author?.avatarColor}
                        size="md"
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      {!grouped && (
                        <div className="flex items-baseline gap-2 mb-0.5">
                          <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {author?.displayName || 'Unknown User'}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            {formatMessageTimestamp(msg.createdAt)}
                          </span>
                          {msg.editedAt && !msg.deleted && (
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              edited
                            </span>
                          )}
                        </div>
                      )}

                      {msg.deleted ? (
                        <p className="text-sm italic text-slate-400 dark:text-slate-500">
                          Message deleted
                        </p>
                      ) : editingId === msg.id ? (
                        <div className="space-y-2 mt-1">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={2}
                            aria-label="Edit message"
                            className="w-full rounded-lg border border-[#4656e0] bg-white dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none"
                          />
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              className="px-3 py-1 rounded-md bg-[#4656e0] text-white font-semibold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {msg.content && (
                            <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                              {msg.content}
                            </p>
                          )}

                          {/* Attachments */}
                          {msg.attachments.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {msg.attachments.map((att) =>
                                att.isImage ? (
                                  <a
                                    key={att.id}
                                    href={att.url}
                                    download={att.name}
                                    className="block rounded-xl overflow-hidden border border-slate-200 dark:border-[#2c3140] max-w-xs"
                                  >
                                    <img
                                      src={att.url}
                                      alt={att.name}
                                      className="max-h-60 w-auto object-cover"
                                    />
                                  </a>
                                ) : (
                                  <a
                                    key={att.id}
                                    href={att.url}
                                    download={att.name}
                                    className="inline-flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 dark:border-[#2c3140] dark:bg-[#171920] hover:border-[#4656e0] transition-colors"
                                  >
                                    <FileText className="h-4 w-4 text-[#4656e0] dark:text-[#8492ff]" />
                                    <div className="min-w-0">
                                      <div className="text-xs font-medium text-slate-900 dark:text-white truncate max-w-[200px]">
                                        {att.name}
                                      </div>
                                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                        {formatFileSize(att.size)}
                                      </div>
                                    </div>
                                    <Download className="h-3.5 w-3.5 text-slate-400" />
                                  </a>
                                )
                              )}
                            </div>
                          )}

                          {/* Reactions + read receipt */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {msg.reactions.map((r) => {
                              const reacted = r.userIds.includes(currentUser.id);
                              return (
                                <button
                                  key={r.emoji}
                                  type="button"
                                  onClick={() => reactToMessage(conversationId, msg.id, r.emoji)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs border transition-colors ${
                                    reacted
                                      ? 'border-[#4656e0]/50 bg-[#4656e0]/10 text-[#3947c7] dark:border-[#5b6df6]/60 dark:bg-[#5b6df6]/15 dark:text-[#b4beff]'
                                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-[#2c3140] dark:bg-[#171920] dark:text-slate-300 dark:hover:border-slate-600'
                                  }`}
                                >
                                  <span>{r.emoji}</span>
                                  <span className="font-mono tabular-nums text-[11px] font-medium">
                                    {r.userIds.length}
                                  </span>
                                </button>
                              );
                            })}

                            {isMine && idx === messages.length - 1 && (
                              <span
                                title={isReadByOther ? 'Read' : 'Delivered'}
                                className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 ml-1"
                              >
                                {isReadByOther ? (
                                  <>
                                    <CheckCheck className="h-3.5 w-3.5 text-[#4656e0] dark:text-[#7c8cff]" />
                                    <span>Read</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Delivered</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Hover actions toolbar */}
                  {!msg.deleted && editingId !== msg.id && (
                    <div className="hidden group-hover:flex items-center gap-0.5 absolute right-2 -top-3 z-10 rounded-lg border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#171920] p-0.5 shadow-sm">
                      <button
                        type="button"
                        onClick={() =>
                          setEmojiMenuMsgId(emojiMenuMsgId === msg.id ? null : msg.id)
                        }
                        title="Add reaction"
                        aria-label="Add reaction"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934]"
                      >
                        <Smile className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyTo(msg)}
                        title="Reply"
                        aria-label="Reply to message"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934]"
                      >
                        <CornerUpLeft className="h-3.5 w-3.5" />
                      </button>
                      {isMine && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg.id);
                            setEditingText(msg.content);
                          }}
                          title="Edit"
                          aria-label="Edit message"
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {(isMine || canDeleteOthers) && (
                        <button
                          type="button"
                          onClick={() => deleteMessage(conversationId, msg.id, server?.id)}
                          title="Delete"
                          aria-label="Delete message"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Quick emoji picker */}
                  {emojiMenuMsgId === msg.id && (
                    <div className="absolute right-2 top-6 z-20 rounded-xl border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#111318] p-1.5 shadow-lg flex items-center gap-1">
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            reactToMessage(conversationId, msg.id, emoji);
                            setEmojiMenuMsgId(null);
                          }}
                          className="h-7 w-7 rounded-md hover:bg-slate-100 dark:hover:bg-[#252934] flex items-center justify-center text-base"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <div className="px-4 sm:px-6 pb-4 pt-1 shrink-0">
        {errorBanner && (
          <div
            role="alert"
            className="mb-2 rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center justify-between"
          >
            <span>{errorBanner}</span>
            <button type="button" onClick={() => setErrorBanner(null)} aria-label="Dismiss error">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {replyTo && (
          <div className="mb-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#252934] flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span className="truncate">
              Replying to{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {usersById.get(replyTo.authorId)?.displayName || 'User'}
              </span>
              : {replyTo.content || 'Attachment'}
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="ml-2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 dark:border-[#2c3140] dark:bg-[#252934] px-2.5 py-1.5 text-xs"
              >
                {att.isImage ? (
                  <img src={att.url} alt={att.name} className="h-6 w-6 rounded object-cover" />
                ) : (
                  <FileText className="h-4 w-4 text-[#4656e0] dark:text-[#8492ff]" />
                )}
                <span className="truncate max-w-[140px] text-slate-800 dark:text-slate-200">
                  {att.name}
                </span>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  aria-label={`Remove ${att.name}`}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="relative rounded-xl border border-slate-200 bg-[#f4f6f9] dark:border-[#2c3140] dark:bg-[#252934] px-2.5 py-2 flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFileChange}
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach image or file (max 350 KB local)"
            aria-label="Attach image or file"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#313644] transition-colors shrink-0"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          <textarea
            rows={1}
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              channel ? `Message #${channel.name}` : `Message ${headerTitle}`
            }
            aria-label="Message input"
            className="flex-1 bg-transparent py-1.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none max-h-36"
          />

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setComposerEmojiOpen((v) => !v)}
              title="Insert emoji"
              aria-label="Insert emoji"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#313644] transition-colors"
            >
              <Smile className="h-4 w-4" />
            </button>
            {composerEmojiOpen && (
              <div className="absolute right-0 bottom-11 z-20 rounded-xl border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#111318] p-1.5 shadow-lg flex items-center gap-1">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setDraft((prev) => `${prev}${emoji}`);
                      setComposerEmojiOpen(false);
                    }}
                    className="h-7 w-7 rounded-md hover:bg-slate-100 dark:hover:bg-[#252934] flex items-center justify-center text-base"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={!draft.trim() && attachments.length === 0}
            aria-label="Send message"
            className="p-2 rounded-lg bg-[#4656e0] hover:bg-[#3947c7] dark:bg-[#5b6df6] dark:hover:bg-[#4b5be0] text-white disabled:opacity-40 transition-colors shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>

        {/* Typing indicator line */}
        <div className="h-4 mt-1 px-1 text-[11px] text-slate-500 dark:text-slate-400">
          {typers.length > 0 && (
            <span>
              {typers.join(', ')} {typers.length === 1 ? 'is' : 'are'} typing…
            </span>
          )}
        </div>
      </div>
    </main>
  );
}

import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Hash,
  LogOut,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  Pencil,
} from 'lucide-react';
import { useMessaging } from '../store/messagingEngine';
import {
  getConversationDisplayName,
  hasServerPermission,
} from '../utils/messagingLogic';
import type { PresenceStatus, ServerChannel } from '../types/messaging';
import { Avatar, PRESENCE_LABELS } from './Avatar';

interface SidebarPanelProps {
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onOpenCreateDM: () => void;
  onOpenCreateGroup: () => void;
  onOpenInvite: (serverId: string) => void;
  onOpenServerSettings: (serverId: string) => void;
  onOpenCreateChannel: (serverId: string, categoryId?: string) => void;
  onOpenEditChannel: (serverId: string, channel: ServerChannel) => void;
  onOpenCreateCategory: (serverId: string) => void;
  onNavigate?: () => void;
}

export function SidebarPanel({
  onOpenSearch,
  onOpenSettings,
  onOpenCreateDM,
  onOpenCreateGroup,
  onOpenInvite,
  onOpenServerSettings,
  onOpenCreateChannel,
  onOpenEditChannel,
  onOpenCreateCategory,
  onNavigate,
}: SidebarPanelProps) {
  const {
    state,
    currentUser,
    usersById,
    activeDestination,
    setActiveDestination,
    updateProfile,
    deleteChannel,
    leaveServer,
    signOut,
  } = useMessaging();

  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [serverMenuOpen, setServerMenuOpen] = useState(false);
  const [presenceMenuOpen, setPresenceMenuOpen] = useState(false);

  if (!state || !currentUser) return null;

  const userUnread = state.unreadCounts[currentUser.id] ?? {};

  const activeServer =
    activeDestination.mode === 'server'
      ? state.servers.find((s) => s.id === activeDestination.serverId) ?? null
      : null;

  const toggleCat = (id: string) =>
    setCollapsedCategories((prev) => ({ ...prev, [id]: !prev[id] }));

  const canManageChannels = activeServer
    ? hasServerPermission(activeServer, currentUser.id, 'manageChannels')
    : false;
  const canManageServer = activeServer
    ? hasServerPermission(activeServer, currentUser.id, 'manageServer')
    : false;
  const canInvite = activeServer
    ? hasServerPermission(activeServer, currentUser.id, 'inviteMembers')
    : false;

  const myConversations = state.conversations
    .filter((c) => c.memberIds.includes(currentUser.id))
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt);

  return (
    <aside className="w-[248px] shrink-0 h-full bg-[#f4f6f9] dark:bg-[#171920] border-r border-slate-200 dark:border-[#242834] flex flex-col">
      {/* Header */}
      {activeDestination.mode === 'home' || !activeServer ? (
        <div className="h-14 px-3.5 border-b border-slate-200 dark:border-[#242834] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="w-full h-9 px-3 rounded-lg bg-slate-200/70 dark:bg-[#111318] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 text-xs flex items-center gap-2 transition-colors"
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Find users or messages…</span>
          </button>
        </div>
      ) : (
        <div className="relative h-14 border-b border-slate-200 dark:border-[#242834] shrink-0">
          <button
            type="button"
            onClick={() => setServerMenuOpen((v) => !v)}
            aria-expanded={serverMenuOpen}
            className="w-full h-full px-4 flex items-center justify-between text-left hover:bg-slate-200/50 dark:hover:bg-[#1f232e] transition-colors"
          >
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              {activeServer.name}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${
                serverMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {serverMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setServerMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                className="absolute left-3 right-3 top-[52px] z-30 rounded-xl border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#111318] p-1.5 shadow-lg space-y-0.5"
              >
                {canInvite && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setServerMenuOpen(false);
                      onOpenInvite(activeServer.id);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#4656e0] dark:text-[#8492ff] hover:bg-slate-100 dark:hover:bg-[#1f232e]"
                  >
                    <span>Invite People</span>
                    <UserPlus className="h-3.5 w-3.5" />
                  </button>
                )}
                {canManageChannels && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setServerMenuOpen(false);
                        onOpenCreateChannel(activeServer.id);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f232e]"
                    >
                      <span>Create Channel</span>
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setServerMenuOpen(false);
                        onOpenCreateCategory(activeServer.id);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f232e]"
                    >
                      <span>Create Category</span>
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                {canManageServer && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setServerMenuOpen(false);
                      onOpenServerSettings(activeServer.id);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f232e]"
                  >
                    <span>Server Settings & Roles</span>
                    <Shield className="h-3.5 w-3.5" />
                  </button>
                )}
                {activeServer.ownerId !== currentUser.id && (
                  <>
                    <div className="my-1 h-px bg-slate-200 dark:bg-[#242834]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setServerMenuOpen(false);
                        leaveServer(activeServer.id);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <span>Leave Server</span>
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Main list area */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {activeDestination.mode === 'home' || !activeServer ? (
          <>
            <div className="px-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Direct Messages
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={onOpenCreateDM}
                  title="New direct message"
                  aria-label="New direct message"
                  className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onOpenCreateGroup}
                  title="New group chat"
                  aria-label="New group chat"
                  className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934]"
                >
                  <Users className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-0.5">
              {myConversations.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No conversations yet. Click + to start messaging.
                </div>
              ) : (
                myConversations.map((conv) => {
                  const isActive =
                    activeDestination.mode === 'home' &&
                    activeDestination.conversationId === conv.id;
                  const unread = userUnread[conv.id] ?? 0;
                  const label = getConversationDisplayName(conv, currentUser.id, usersById);
                  const otherId =
                    conv.type === 'dm'
                      ? conv.memberIds.find((id) => id !== currentUser.id)
                      : undefined;
                  const otherUser = otherId ? usersById.get(otherId) : undefined;
                  const lastMsg = state.messages[conv.id]?.[state.messages[conv.id].length - 1];
                  const subline =
                    conv.type === 'group'
                      ? `${conv.memberIds.length} members`
                      : lastMsg?.deleted
                      ? 'Message deleted'
                      : otherUser?.statusMessage || `@${otherUser?.username ?? ''}`;

                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        setActiveDestination({ mode: 'home', conversationId: conv.id });
                        onNavigate?.();
                      }}
                      className={`w-full px-2 py-2 rounded-lg flex items-center gap-2.5 text-left transition-colors ${
                        isActive
                          ? 'bg-slate-200/90 dark:bg-[#252934] text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-[#1f232e]'
                      }`}
                    >
                      {conv.type === 'group' ? (
                        <Avatar
                          name={label}
                          color={conv.avatarColor || '#5b6df6'}
                          size="sm"
                          shape="rounded"
                        />
                      ) : (
                        <Avatar
                          name={label}
                          src={otherUser?.avatarUrl}
                          color={otherUser?.avatarColor}
                          size="sm"
                          presence={otherUser?.presence}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm truncate ${unread > 0 ? 'font-semibold text-slate-900 dark:text-white' : 'font-medium'}`}>
                            {label}
                          </span>
                          {unread > 0 && (
                            <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-[#4656e0] dark:bg-[#5b6df6] text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                              {unread}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {subline}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <>
            {activeServer.categories
              .slice()
              .sort((a, b) => a.position - b.position)
              .map((cat) => {
                const isCollapsed = Boolean(collapsedCategories[cat.id]);
                const catChannels = activeServer.channels
                  .filter((ch) => ch.categoryId === cat.id)
                  .sort((a, b) => a.position - b.position);

                return (
                  <div key={cat.id} className="space-y-0.5">
                    <div className="px-1.5 flex items-center justify-between group">
                      <button
                        type="button"
                        onClick={() => toggleCat(cat.id)}
                        className="flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        <span className="truncate">{cat.name}</span>
                      </button>
                      {canManageChannels && (
                        <button
                          type="button"
                          onClick={() => onOpenCreateChannel(activeServer.id, cat.id)}
                          title={`Add channel to ${cat.name}`}
                          aria-label={`Add channel to ${cat.name}`}
                          className="p-0.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white opacity-70 group-hover:opacity-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {!isCollapsed && (
                      <div className="space-y-0.5">
                        {catChannels.map((ch) => {
                          const isActive = activeDestination.channelId === ch.id;
                          const unread = userUnread[ch.id] ?? 0;

                          return (
                            <div
                              key={ch.id}
                              className={`group flex items-center rounded-lg pr-1 transition-colors ${
                                isActive
                                  ? 'bg-slate-200/90 dark:bg-[#252934] text-slate-900 dark:text-white'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-[#1f232e] hover:text-slate-900 dark:hover:text-slate-200'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDestination({
                                    mode: 'server',
                                    serverId: activeServer.id,
                                    channelId: ch.id,
                                  });
                                  onNavigate?.();
                                }}
                                className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left"
                              >
                                {ch.type === 'voice' ? (
                                  <Volume2 className="h-4 w-4 shrink-0 opacity-75" />
                                ) : (
                                  <Hash className="h-4 w-4 shrink-0 opacity-75" />
                                )}
                                <span
                                  className={`text-sm truncate ${
                                    unread > 0 || isActive ? 'font-semibold' : 'font-medium'
                                  }`}
                                >
                                  {ch.name}
                                </span>
                                {unread > 0 && !isActive && (
                                  <span className="ml-auto shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-[#4656e0] dark:bg-[#5b6df6] text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                                    {unread}
                                  </span>
                                )}
                              </button>
                              {canManageChannels && (
                                <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onOpenEditChannel(activeServer.id, ch)}
                                    title={`Edit #${ch.name}`}
                                    aria-label={`Edit #${ch.name}`}
                                    className="p-1 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  {activeServer.channels.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => deleteChannel(activeServer.id, ch.id)}
                                      title={`Delete #${ch.name}`}
                                      aria-label={`Delete #${ch.name}`}
                                      className="p-1 rounded text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
          </>
        )}
      </div>

      {/* Bottom user profile strip */}
      <div className="relative h-14 px-2.5 border-t border-slate-200 dark:border-[#242834] bg-[#ebeff5] dark:bg-[#13151b] flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setPresenceMenuOpen((v) => !v)}
          className="flex-1 min-w-0 flex items-center gap-2.5 p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#1f232e] text-left transition-colors"
          aria-label="Change status"
        >
          <Avatar
            name={currentUser.displayName}
            src={currentUser.avatarUrl}
            color={currentUser.avatarColor}
            size="sm"
            presence={currentUser.presence}
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {currentUser.displayName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {currentUser.statusMessage || PRESENCE_LABELS[currentUser.presence]}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="User settings"
          aria-label="User settings"
          className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#252934] transition-colors"
        >
          <Settings className="h-4 w-4" />
        </button>

        {presenceMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setPresenceMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="absolute left-2.5 bottom-[60px] z-30 w-52 rounded-xl border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#111318] p-1.5 shadow-lg space-y-0.5">
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                @{currentUser.username} · {PRESENCE_LABELS[currentUser.presence]}
              </div>
              {(['online', 'idle', 'dnd', 'offline'] as PresenceStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    updateProfile({ presence: status });
                    setPresenceMenuOpen(false);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center gap-2 transition-colors ${
                    currentUser.presence === status
                      ? 'bg-slate-100 dark:bg-[#252934] font-semibold text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f232e]'
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      status === 'online'
                        ? 'bg-emerald-500'
                        : status === 'idle'
                        ? 'bg-amber-500'
                        : status === 'dnd'
                        ? 'bg-rose-500'
                        : 'bg-slate-400'
                    }`}
                  />
                  <span>{PRESENCE_LABELS[status]}</span>
                </button>
              ))}
              <div className="my-1 h-px bg-slate-200 dark:bg-[#242834]" />
              <button
                type="button"
                onClick={() => {
                  setPresenceMenuOpen(false);
                  signOut();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

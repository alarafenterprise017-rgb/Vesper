import { useMemo, useState } from 'react';
import { Hash, MessageSquare, Search, Server, Users, X } from 'lucide-react';
import { useMessaging } from '../store/messagingEngine';
import { formatMessageTimestamp, runGlobalSearch } from '../utils/messagingLogic';
import { Avatar } from './Avatar';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

type SearchTab = 'all' | 'users' | 'servers' | 'channels' | 'messages';

export function SearchModal({ open, onClose }: SearchModalProps) {
  const { state, currentUser, publicUsers, openOrCreateDM, setActiveDestination } = useMessaging();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<SearchTab>('all');

  const results = useMemo(() => {
    if (!state || !currentUser) return null;
    return runGlobalSearch(
      query,
      currentUser.id,
      publicUsers,
      state.conversations,
      state.servers,
      state.messages
    );
  }, [query, state, currentUser, publicUsers]);

  if (!open || !results) return null;

  const showUsers = tab === 'all' || tab === 'users';
  const showServers = tab === 'all' || tab === 'servers';
  const showChannels = tab === 'all' || tab === 'channels';
  const showMessages = tab === 'all' || tab === 'messages';

  const hasAny =
    (showUsers && results.users.length > 0) ||
    (showServers && results.servers.length > 0) ||
    (showChannels && results.channels.length > 0) ||
    (showMessages && results.messages.length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global search"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-[10vh] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#171920] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-3.5 border-b border-slate-200 dark:border-[#242834] flex items-center gap-2.5">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search users, servers, channels, or messages…"
            aria-label="Search query"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-200 dark:border-[#242834] flex items-center gap-1 overflow-x-auto">
          {(
            [
              ['all', 'All'],
              ['users', 'Users'],
              ['servers', 'Servers'],
              ['channels', 'Channels'],
              ['messages', 'Messages'],
            ] as Array<[SearchTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-[#4656e0] dark:bg-[#5b6df6] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#252934]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-3 space-y-4">
          {!hasAny && (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {query.trim() ? `No matches found for "${query}".` : 'Start typing to search messages and channels.'}
            </div>
          )}

          {showUsers && results.users.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                <span>Users</span>
              </div>
              {results.users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    openOrCreateDM(u.id);
                    onClose();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-[#252934] text-left transition-colors"
                >
                  <Avatar name={u.displayName} src={u.avatarUrl} color={u.avatarColor} size="sm" presence={u.presence} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{u.displayName}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">@{u.username}</div>
                  </div>
                  <span className="text-[11px] font-medium text-[#4656e0] dark:text-[#8492ff]">Message</span>
                </button>
              ))}
            </div>
          )}

          {showServers && results.servers.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5" />
                <span>Servers</span>
              </div>
              {results.servers.map((srv) => (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => {
                    const ch = srv.channels.find((c) => c.type === 'text') ?? srv.channels[0];
                    setActiveDestination({ mode: 'server', serverId: srv.id, channelId: ch?.id ?? null });
                    onClose();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-[#252934] text-left transition-colors"
                >
                  <Avatar name={srv.name} src={srv.iconUrl} color={srv.iconColor} size="sm" shape="rounded" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{srv.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {srv.members.length} members · {srv.channels.length} channels
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {showChannels && results.channels.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Hash className="h-3.5 w-3.5" />
                <span>Channels</span>
              </div>
              {results.channels.map(({ server, channel }) => (
                <button
                  key={channel.id}
                  type="button"
                  onClick={() => {
                    setActiveDestination({ mode: 'server', serverId: server.id, channelId: channel.id });
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-[#252934] text-left transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Hash className="h-4 w-4 text-slate-400 shrink-0" />
                    <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {channel.name}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{server.name}</span>
                </button>
              ))}
            </div>
          )}

          {showMessages && results.messages.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Messages</span>
              </div>
              {results.messages.map((hit) => (
                <button
                  key={hit.message.id}
                  type="button"
                  onClick={() => {
                    setActiveDestination(hit.destination);
                    onClose();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-[#252934] text-left transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {hit.author?.displayName || 'User'} ·{' '}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        {hit.contextLabel}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                      {formatMessageTimestamp(hit.message.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {hit.message.content}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

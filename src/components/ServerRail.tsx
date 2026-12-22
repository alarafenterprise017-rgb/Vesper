import { Compass, MessageSquare, Moon, Plus, Sun } from 'lucide-react';
import { useMessaging } from '../store/messagingEngine';
import { totalUnreadCount } from '../utils/messagingLogic';
import { Avatar } from './Avatar';

interface ServerRailProps {
  onOpenCreateServer: () => void;
  onOpenJoinServer: () => void;
  onNavigate?: () => void;
}

export function ServerRail({ onOpenCreateServer, onOpenJoinServer, onNavigate }: ServerRailProps) {
  const {
    state,
    currentUser,
    activeDestination,
    setActiveDestination,
    theme,
    toggleTheme,
  } = useMessaging();

  if (!state || !currentUser) return null;

  const userServers = state.servers.filter((s) =>
    s.members.some((m) => m.userId === currentUser.id)
  );
  const userUnread = state.unreadCounts[currentUser.id] ?? {};
  const dmUnreadTotal = state.conversations
    .filter((c) => c.memberIds.includes(currentUser.id))
    .reduce((sum, c) => sum + (userUnread[c.id] ?? 0), 0);

  const isHomeActive = activeDestination.mode === 'home';

  return (
    <nav
      aria-label="Servers and direct messages"
      className="w-[72px] shrink-0 h-full bg-[#e9edf3] dark:bg-[#111318] border-r border-slate-200/80 dark:border-[#222631] flex flex-col items-center py-3 gap-2 select-none"
    >
      {/* Direct messages home button */}
      <div className="relative w-full flex justify-center">
        {isHomeActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 -translate-y-1/2 h-8 w-1 rounded-r-full bg-[#4656e0] dark:bg-[#5b6df6]"
          />
        )}
        <button
          type="button"
          onClick={() => {
            const firstConv = state.conversations.find((c) => c.memberIds.includes(currentUser.id));
            setActiveDestination({
              mode: 'home',
              conversationId:
                activeDestination.mode === 'home' && activeDestination.conversationId
                  ? activeDestination.conversationId
                  : firstConv?.id ?? null,
            });
            onNavigate?.();
          }}
          title="Direct Messages"
          aria-label={`Direct Messages${dmUnreadTotal > 0 ? `, ${dmUnreadTotal} unread` : ''}`}
          className={`relative h-12 w-12 flex items-center justify-center transition-all duration-150 ${
            isHomeActive
              ? 'rounded-2xl bg-[#4656e0] dark:bg-[#5b6df6] text-white'
              : 'rounded-[24px] hover:rounded-2xl bg-white dark:bg-[#1d2028] text-slate-700 dark:text-slate-200 hover:bg-[#4656e0] hover:text-white dark:hover:bg-[#5b6df6]'
          }`}
        >
          <MessageSquare className="h-5 w-5" />
          {dmUnreadTotal > 0 && (
            <span className="absolute -bottom-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center border-2 border-[#e9edf3] dark:border-[#111318]">
              {dmUnreadTotal > 99 ? '99+' : dmUnreadTotal}
            </span>
          )}
        </button>
      </div>

      <div className="w-8 h-px bg-slate-300/80 dark:bg-[#2a2f3d] my-1" />

      {/* Server icons */}
      <div className="flex-1 w-full flex flex-col items-center gap-2 overflow-y-auto overflow-x-hidden px-1">
        {userServers.map((server) => {
          const isActive =
            activeDestination.mode === 'server' && activeDestination.serverId === server.id;
          const serverUnread = server.channels.reduce(
            (sum, ch) => sum + (userUnread[ch.id] ?? 0),
            0
          );

          return (
            <div key={server.id} className="relative w-full flex justify-center">
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 h-8 w-1 rounded-r-full bg-[#4656e0] dark:bg-[#5b6df6]"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  const firstText =
                    server.channels.find((c) => c.type === 'text') ?? server.channels[0];
                  setActiveDestination({
                    mode: 'server',
                    serverId: server.id,
                    channelId: firstText?.id ?? null,
                  });
                  onNavigate?.();
                }}
                title={server.name}
                aria-label={`Server ${server.name}${serverUnread > 0 ? `, ${serverUnread} unread` : ''}`}
                className={`relative h-12 w-12 overflow-hidden transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b6df6] ${
                  isActive ? 'rounded-2xl ring-2 ring-[#4656e0] dark:ring-[#5b6df6]' : 'rounded-[24px] hover:rounded-2xl'
                }`}
              >
                <Avatar
                  name={server.name}
                  src={server.iconUrl}
                  color={server.iconColor}
                  size="lg"
                  shape="square"
                />
              </button>
              {serverUnread > 0 && !isActive && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-0.5 right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center border-2 border-[#e9edf3] dark:border-[#111318]"
                >
                  {serverUnread > 99 ? '99+' : serverUnread}
                </span>
              )}
            </div>
          );
        })}

        <div className="w-8 h-px bg-slate-300/80 dark:bg-[#2a2f3d] my-1" />

        <button
          type="button"
          onClick={onOpenCreateServer}
          title="Create a server"
          aria-label="Create a server"
          className="h-12 w-12 rounded-[24px] hover:rounded-2xl bg-white dark:bg-[#1d2028] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white dark:hover:bg-emerald-600 dark:hover:text-white flex items-center justify-center transition-all duration-150"
        >
          <Plus className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onOpenJoinServer}
          title="Join server by invite code"
          aria-label="Join server by invite code"
          className="h-12 w-12 rounded-[24px] hover:rounded-2xl bg-white dark:bg-[#1d2028] text-slate-600 dark:text-slate-300 hover:bg-[#4656e0] hover:text-white dark:hover:bg-[#5b6df6] dark:hover:text-white flex items-center justify-center transition-all duration-150"
        >
          <Compass className="h-5 w-5" />
        </button>
      </div>

      {/* Bottom theme toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="mt-1 h-10 w-10 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#1d2028] flex items-center justify-center transition-colors"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      {/* Hidden usage guard for helper */}
      <span className="sr-only">{totalUnreadCount(userUnread)} total unread messages</span>
    </nav>
  );
}

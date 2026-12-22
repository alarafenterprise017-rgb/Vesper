import { useState } from 'react';
import { X } from 'lucide-react';
import { MessagingProvider, useMessaging } from './store/messagingEngine';
import type { ServerChannel } from './types/messaging';
import { AuthScreen } from './components/AuthScreen';
import { ServerRail } from './components/ServerRail';
import { SidebarPanel } from './components/SidebarPanel';
import { ChatView } from './components/ChatView';
import { MemberSidebar } from './components/MemberSidebar';
import { SearchModal } from './components/SearchModal';
import { VoiceRoomPanel } from './components/VoiceRoomPanel';
import { SettingsModal } from './components/SettingsModal';
import {
  CategoryModal,
  ChannelModal,
  CreateServerModal,
  InviteModal,
  JoinServerModal,
  NewDMModal,
  NewGroupModal,
  ServerSettingsModal,
} from './components/WorkspaceModals';

function MessagingWorkspace() {
  const { ready, state, currentUser, activeDestination } = useMessaging();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showMemberList, setShowMemberList] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [joinServerOpen, setJoinServerOpen] = useState(false);
  const [newDMOpen, setNewDMOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [inviteServerId, setInviteServerId] = useState<string | null>(null);
  const [serverSettingsId, setServerSettingsId] = useState<string | null>(null);
  const [channelModal, setChannelModal] = useState<{
    serverId: string;
    categoryId?: string;
    editingChannel?: ServerChannel | null;
  } | null>(null);
  const [categoryServerId, setCategoryServerId] = useState<string | null>(null);
  const [pendingVerifyCode, setPendingVerifyCode] = useState<string | null>(null);

  if (!ready || !state) {
    return (
      <div className="h-screen w-full bg-[#f4f6f9] dark:bg-[#111318] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Loading Vesper workspace…
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen onVerificationPending={(code) => setPendingVerifyCode(code)} />;
  }

  const activeServer =
    activeDestination.mode === 'server'
      ? state.servers.find((s) => s.id === activeDestination.serverId) ?? null
      : null;

  const activeChannel =
    activeServer && activeDestination.mode === 'server'
      ? activeServer.channels.find((ch) => ch.id === activeDestination.channelId) ?? null
      : null;

  const activeConversation =
    activeDestination.mode === 'home' && activeDestination.conversationId
      ? state.conversations.find((c) => c.id === activeDestination.conversationId) ?? null
      : null;

  const hasMemberSidebar = Boolean(activeServer || activeConversation?.type === 'group');

  return (
    <div className="h-screen w-full overflow-hidden flex bg-white dark:bg-[#1d2028] text-slate-900 dark:text-slate-100">
      {/* Desktop rail + sidebar */}
      <div className="hidden md:flex h-full shrink-0">
        <ServerRail
          onOpenCreateServer={() => setCreateServerOpen(true)}
          onOpenJoinServer={() => setJoinServerOpen(true)}
        />
        <SidebarPanel
          onOpenSearch={() => setSearchOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCreateDM={() => setNewDMOpen(true)}
          onOpenCreateGroup={() => setNewGroupOpen(true)}
          onOpenInvite={(serverId) => setInviteServerId(serverId)}
          onOpenServerSettings={(serverId) => setServerSettingsId(serverId)}
          onOpenCreateChannel={(serverId, categoryId) =>
            setChannelModal({ serverId, categoryId, editingChannel: null })
          }
          onOpenEditChannel={(serverId, channel) =>
            setChannelModal({ serverId, editingChannel: channel })
          }
          onOpenCreateCategory={(serverId) => setCategoryServerId(serverId)}
        />
      </div>

      {/* Mobile slide-over navigation drawer */}
      {mobileNavOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full max-w-[90vw] shadow-2xl">
            <ServerRail
              onOpenCreateServer={() => {
                setMobileNavOpen(false);
                setCreateServerOpen(true);
              }}
              onOpenJoinServer={() => {
                setMobileNavOpen(false);
                setJoinServerOpen(true);
              }}
            />
            <SidebarPanel
              onOpenSearch={() => {
                setMobileNavOpen(false);
                setSearchOpen(true);
              }}
              onOpenSettings={() => {
                setMobileNavOpen(false);
                setSettingsOpen(true);
              }}
              onOpenCreateDM={() => {
                setMobileNavOpen(false);
                setNewDMOpen(true);
              }}
              onOpenCreateGroup={() => {
                setMobileNavOpen(false);
                setNewGroupOpen(true);
              }}
              onOpenInvite={(serverId) => {
                setMobileNavOpen(false);
                setInviteServerId(serverId);
              }}
              onOpenServerSettings={(serverId) => {
                setMobileNavOpen(false);
                setServerSettingsId(serverId);
              }}
              onOpenCreateChannel={(serverId, categoryId) => {
                setMobileNavOpen(false);
                setChannelModal({ serverId, categoryId, editingChannel: null });
              }}
              onOpenEditChannel={(serverId, channel) => {
                setMobileNavOpen(false);
                setChannelModal({ serverId, editingChannel: channel });
              }}
              onOpenCreateCategory={(serverId) => {
                setMobileNavOpen(false);
                setCategoryServerId(serverId);
              }}
              onNavigate={() => setMobileNavOpen(false)}
            />
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="absolute -right-10 top-3 h-8 w-8 rounded-full bg-white dark:bg-[#171920] text-slate-700 dark:text-white flex items-center justify-center shadow"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main chat pane */}
      <ChatView
        server={activeServer}
        channel={activeChannel}
        conversation={activeConversation}
        showMemberList={showMemberList}
        onToggleMemberList={() => setShowMemberList((v) => !v)}
        onOpenMobileMenu={() => setMobileNavOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenVoicePanel={() => setVoiceOpen(true)}
        pendingVerifyCode={pendingVerifyCode}
        onClearVerifyCode={() => setPendingVerifyCode(null)}
      />

      {/* Right member sidebar (desktop) */}
      {hasMemberSidebar && showMemberList && (
        <div className="hidden xl:flex h-full shrink-0">
          <MemberSidebar
            server={activeServer}
            groupConversation={activeConversation?.type === 'group' ? activeConversation : null}
          />
        </div>
      )}

      {/* Modals */}
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      {settingsOpen && <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />}
      <VoiceRoomPanel open={voiceOpen} onClose={() => setVoiceOpen(false)} />
      {createServerOpen && (
        <CreateServerModal open={createServerOpen} onClose={() => setCreateServerOpen(false)} />
      )}
      {joinServerOpen && (
        <JoinServerModal open={joinServerOpen} onClose={() => setJoinServerOpen(false)} />
      )}
      {inviteServerId && (
        <InviteModal serverId={inviteServerId} onClose={() => setInviteServerId(null)} />
      )}
      {serverSettingsId && (
        <ServerSettingsModal
          key={serverSettingsId}
          serverId={serverSettingsId}
          onClose={() => setServerSettingsId(null)}
        />
      )}
      {channelModal && (
        <ChannelModal
          key={`${channelModal.serverId}-${channelModal.editingChannel?.id ?? 'new'}`}
          serverId={channelModal.serverId}
          initialCategoryId={channelModal.categoryId}
          editingChannel={channelModal.editingChannel}
          onClose={() => setChannelModal(null)}
        />
      )}
      {categoryServerId && (
        <CategoryModal serverId={categoryServerId} onClose={() => setCategoryServerId(null)} />
      )}
      {newDMOpen && <NewDMModal open={newDMOpen} onClose={() => setNewDMOpen(false)} />}
      {newGroupOpen && <NewGroupModal open={newGroupOpen} onClose={() => setNewGroupOpen(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <MessagingProvider>
      <MessagingWorkspace />
    </MessagingProvider>
  );
}

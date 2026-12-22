import { MessageSquare, Shield, UserMinus } from 'lucide-react';
import { useMessaging } from '../store/messagingEngine';
import type { CommunityServer, DirectConversation, ServerRole } from '../types/messaging';
import { canAssignRole, hasServerPermission } from '../utils/messagingLogic';
import { Avatar, PRESENCE_LABELS } from './Avatar';

interface MemberSidebarProps {
  server?: CommunityServer | null;
  groupConversation?: DirectConversation | null;
}

const ROLE_ORDER: ServerRole[] = ['owner', 'administrator', 'moderator', 'member'];
const ROLE_LABELS: Record<ServerRole, string> = {
  owner: 'Owner',
  administrator: 'Administrators',
  moderator: 'Moderators',
  member: 'Members',
};

export function MemberSidebar({ server, groupConversation }: MemberSidebarProps) {
  const { currentUser, usersById, openOrCreateDM, assignMemberRole, kickMember } = useMessaging();
  if (!currentUser) return null;

  if (groupConversation) {
    return (
      <aside
        aria-label="Group members"
        className="w-[240px] shrink-0 h-full bg-[#f4f6f9] dark:bg-[#171920] border-l border-slate-200 dark:border-[#242834] overflow-y-auto p-3 space-y-4"
      >
        <div className="px-2">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Participants · {groupConversation.memberIds.length}
          </h2>
        </div>
        <div className="space-y-1">
          {groupConversation.memberIds.map((id) => {
            const profile = usersById.get(id);
            if (!profile) return null;
            return (
              <div
                key={id}
                className="group flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-200/50 dark:hover:bg-[#1f232e] transition-colors"
              >
                <Avatar
                  name={profile.displayName}
                  src={profile.avatarUrl}
                  color={profile.avatarColor}
                  size="sm"
                  presence={profile.presence}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {profile.displayName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {profile.statusMessage || PRESENCE_LABELS[profile.presence]}
                  </div>
                </div>
                {id !== currentUser.id && (
                  <button
                    type="button"
                    onClick={() => openOrCreateDM(id)}
                    title={`Message ${profile.displayName}`}
                    aria-label={`Message ${profile.displayName}`}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </aside>
    );
  }

  if (!server) return null;

  const canKick = hasServerPermission(server, currentUser.id, 'kickMembers');

  return (
    <aside
      aria-label="Server members"
      className="w-[240px] shrink-0 h-full bg-[#f4f6f9] dark:bg-[#171920] border-l border-slate-200 dark:border-[#242834] overflow-y-auto p-3 space-y-5"
    >
      {ROLE_ORDER.map((role) => {
        const members = server.members.filter((m) => m.role === role);
        if (members.length === 0) return null;

        return (
          <div key={role} className="space-y-1">
            <h2 className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              {role === 'owner' && <Shield className="h-3 w-3 text-amber-500" />}
              <span>
                {ROLE_LABELS[role]} · {members.length}
              </span>
            </h2>
            <div className="space-y-0.5">
              {members.map((member) => {
                const profile = usersById.get(member.userId);
                if (!profile) return null;
                const isMe = member.userId === currentUser.id;
                const canModRole = canAssignRole(server, currentUser.id, member.userId, 'member').allowed;

                return (
                  <div
                    key={member.userId}
                    className="group rounded-lg px-2 py-1.5 hover:bg-slate-200/50 dark:hover:bg-[#1f232e] transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        name={profile.displayName}
                        src={profile.avatarUrl}
                        color={profile.avatarColor}
                        size="sm"
                        presence={profile.presence}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {profile.displayName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {profile.statusMessage || PRESENCE_LABELS[profile.presence]}
                        </div>
                      </div>
                      {!isMe && (
                        <div className="hidden group-hover:flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openOrCreateDM(member.userId)}
                            title={`Direct message ${profile.displayName}`}
                            aria-label={`Direct message ${profile.displayName}`}
                            className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                          </button>
                          {canKick && role !== 'owner' && (
                            <button
                              type="button"
                              onClick={() => kickMember(server.id, member.userId)}
                              title={`Remove ${profile.displayName}`}
                              aria-label={`Remove ${profile.displayName}`}
                              className="p-1 rounded text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {canModRole && !isMe && (
                      <div className="hidden group-hover:block mt-1.5 pl-10">
                        <select
                          aria-label={`Change role for ${profile.displayName}`}
                          value={member.role}
                          onChange={(e) =>
                            assignMemberRole(server.id, member.userId, e.target.value as ServerRole)
                          }
                          className="w-full rounded-md border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200"
                        >
                          <option value="administrator">Administrator</option>
                          <option value="moderator">Moderator</option>
                          <option value="member">Member</option>
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </aside>
  );
}

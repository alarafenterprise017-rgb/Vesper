import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, Copy, Trash2, Upload, UserPlus, X } from 'lucide-react';
import { useMessaging } from '../store/messagingEngine';
import type { RolePermissions, ServerChannel, ServerRole } from '../types/messaging';
import { validateAttachment } from '../utils/messagingLogic';
import { Avatar } from './Avatar';

const SERVER_COLORS = ['#5b6df6', '#0f766e', '#b45309', '#be123c', '#0369a1', '#4338ca', '#475569'];

export function ModalShell({
  title,
  onClose,
  maxWidth = 'max-w-md',
  children,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#171920] shadow-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#242834] flex items-center justify-between shrink-0">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#252934]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function CreateServerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { createServer } = useMessaging();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconColor, setIconColor] = useState(SERVER_COLORS[0]);
  const [iconUrl, setIconUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateAttachment({ name: file.name, size: file.size, type: file.type });
    if (!check.valid || !file.type.startsWith('image/')) {
      setError(check.error || 'Choose a PNG, JPEG, or WebP image under 350 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setIconUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = createServer({ name, description, iconColor, iconUrl });
    if (!res.ok) {
      setError(res.error || 'Could not create server.');
      return;
    }
    setName('');
    setDescription('');
    setIconUrl('');
    onClose();
  };

  return (
    <ModalShell title="Create a Server" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center gap-4">
          <Avatar name={name || 'New'} src={iconUrl} color={iconColor} size="xl" shape="rounded" />
          <div className="space-y-2 flex-1">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2c3140] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#252934] cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload icon</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUpload} />
            </label>
            <div className="flex items-center gap-1.5">
              {SERVER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setIconColor(c)}
                  aria-label={`Select color ${c}`}
                  className={`h-5 w-5 rounded-full transition-transform ${
                    iconColor === c ? 'scale-110 ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-[#171920]' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="srv-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Server name
          </label>
          <input
            id="srv-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Design Systems Guild"
            className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label htmlFor="srv-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Description
          </label>
          <textarea
            id="srv-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this community about?"
            className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white resize-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252934]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#4656e0] hover:bg-[#3947c7] dark:bg-[#5b6df6] dark:hover:bg-[#4b5be0] text-white text-xs font-semibold"
          >
            Create Server
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function JoinServerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { joinServerByInvite } = useMessaging();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = joinServerByInvite(code);
    if (!res.ok) {
      setError(res.error || 'Could not join server.');
      return;
    }
    setCode('');
    onClose();
  };

  return (
    <ModalShell title="Join a Server" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Enter an invite code or full link. Try <span className="font-mono font-semibold text-slate-900 dark:text-white">ATLAS2026</span> or <span className="font-mono font-semibold text-slate-900 dark:text-white">NIGHT808</span>.
        </p>
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="invite-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Invite code or link
          </label>
          <input
            id="invite-code"
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="https://vesper.app/invite/ATLAS2026"
            className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252934]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold">
            Join Server
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function InviteModal({ serverId, onClose }: { serverId: string | null; onClose: () => void }) {
  const { state, publicUsers, createInvite, inviteUserToServer } = useMessaging();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!serverId || !state) return null;
  const server = state.servers.find((s) => s.id === serverId);
  if (!server) return null;

  const activeInvite = server.invites[0];
  const nonMembers = publicUsers.filter((u) => !server.members.some((m) => m.userId === u.id));

  const copyLink = async (code: string) => {
    const link = `${window.location.origin}/invite/${code}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Fallback ignored
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <ModalShell title={`Invite people to ${server.name}`} onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Shareable invite link
          </label>
          {activeInvite ? (
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={`${window.location.origin}/invite/${activeInvite.code}`}
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => copyLink(activeInvite.code)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold shrink-0"
              >
                {copiedCode === activeInvite.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode === activeInvite.code ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              const res = createInvite(server.id);
              if (res.ok && res.data) setFeedback(`Generated fresh code: ${res.data}`);
            }}
            className="text-xs font-semibold text-[#4656e0] dark:text-[#8492ff] hover:underline"
          >
            Generate new invite code
          </button>
          {feedback && <p className="text-xs text-emerald-600 dark:text-emerald-400">{feedback}</p>}
        </div>

        <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-[#242834]">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Registered users not in this server
          </h3>
          {nonMembers.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
              All registered users in this browser are already members.
            </p>
          ) : (
            <div className="space-y-1">
              {nonMembers.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#1f232e]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={u.displayName} src={u.avatarUrl} color={u.avatarColor} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{u.displayName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">@{u.username}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => inviteUserToServer(server.id, u.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2c3140] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#252934]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

export function ChannelModal({
  serverId,
  initialCategoryId,
  editingChannel,
  onClose,
}: {
  serverId: string | null;
  initialCategoryId?: string;
  editingChannel?: ServerChannel | null;
  onClose: () => void;
}) {
  const { state, createChannel, updateChannel } = useMessaging();
  const server = serverId && state ? state.servers.find((s) => s.id === serverId) : null;

  const [name, setName] = useState(editingChannel?.name ?? '');
  const [topic, setTopic] = useState(editingChannel?.topic ?? '');
  const [type, setType] = useState<'text' | 'voice'>(editingChannel?.type ?? 'text');
  const [categoryId, setCategoryId] = useState(initialCategoryId || server?.categories[0]?.id || '');
  const [error, setError] = useState<string | null>(null);

  if (!serverId || !server) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = editingChannel
      ? updateChannel(server.id, editingChannel.id, { name, topic })
      : createChannel({ serverId: server.id, categoryId, name, topic, type });
    if (!res.ok) {
      setError(res.error || 'Could not save channel.');
      return;
    }
    onClose();
  };

  return (
    <ModalShell title={editingChannel ? `Edit #${editingChannel.name}` : 'Create Channel'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {!editingChannel && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('text')}
              className={`p-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                type === 'text'
                  ? 'border-[#4656e0] bg-[#4656e0]/10 text-[#3947c7] dark:border-[#5b6df6] dark:bg-[#5b6df6]/15 dark:text-[#b4beff]'
                  : 'border-slate-200 dark:border-[#2c3140] text-slate-600 dark:text-slate-400'
              }`}
            >
              Text Channel
            </button>
            <button
              type="button"
              onClick={() => setType('voice')}
              className={`p-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                type === 'voice'
                  ? 'border-[#4656e0] bg-[#4656e0]/10 text-[#3947c7] dark:border-[#5b6df6] dark:bg-[#5b6df6]/15 dark:text-[#b4beff]'
                  : 'border-slate-200 dark:border-[#2c3140] text-slate-600 dark:text-slate-400'
              }`}
            >
              Voice Room (Architecture)
            </button>
          </div>
        )}

        {!editingChannel && (
          <div>
            <label htmlFor="ch-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Category
            </label>
            <select
              id="ch-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {server.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="ch-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Channel name
          </label>
          <input
            id="ch-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="product-roadmap"
            className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label htmlFor="ch-topic" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Topic (optional)
          </label>
          <input
            id="ch-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="What should members discuss here?"
            className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252934]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold">
            {editingChannel ? 'Save Changes' : 'Create Channel'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function CategoryModal({ serverId, onClose }: { serverId: string | null; onClose: () => void }) {
  const { createCategory } = useMessaging();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!serverId) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = createCategory(serverId, name);
    if (!res.ok) {
      setError(res.error || 'Could not create category.');
      return;
    }
    setName('');
    onClose();
  };

  return (
    <ModalShell title="Create Category" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        <div>
          <label htmlFor="cat-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Category name
          </label>
          <input
            id="cat-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Resources"
            className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252934]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold">
            Create
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ServerSettingsModal({ serverId, onClose }: { serverId: string | null; onClose: () => void }) {
  const { state, currentUser, updateServer, updateRolePermission, deleteServer } = useMessaging();
  const server = serverId && state ? state.servers.find((s) => s.id === serverId) : null;
  const [name, setName] = useState(server?.name ?? '');
  const [description, setDescription] = useState(server?.description ?? '');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  if (!server || !currentUser) return null;
  const isOwner = server.ownerId === currentUser.id;

  const permLabels: Array<[keyof RolePermissions, string]> = [
    ['manageChannels', 'Manage channels & categories'],
    ['manageRoles', 'Assign member roles'],
    ['deleteAnyMessage', 'Delete any member message'],
    ['inviteMembers', 'Create invites & add members'],
    ['kickMembers', 'Remove members'],
    ['manageServer', 'Edit server profile'],
  ];

  const editableRoles: Array<Exclude<ServerRole, 'owner'>> = ['administrator', 'moderator', 'member'];

  return (
    <ModalShell title={`${server.name} — Settings & Roles`} onClose={onClose} maxWidth="max-w-2xl">
      <div className="space-y-6">
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Server name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const res = updateServer(server.id, { name, description });
                setSavedNotice(res.ok ? 'Server settings saved.' : res.error || 'Error saving.');
              }}
              className="px-4 py-1.5 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold"
            >
              Save Server Details
            </button>
            {savedNotice && <span className="text-xs text-emerald-600 dark:text-emerald-400">{savedNotice}</span>}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-[#242834] space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Role Permissions Matrix
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isOwner
                ? 'Configure what each role can do across channels and moderation.'
                : 'Only the server owner can modify role permissions.'}
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#2c3140]">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#111318] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Permission</th>
                  {editableRoles.map((r) => (
                    <th key={r} className="py-2.5 px-3 font-semibold capitalize text-center">
                      {r}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#242834]">
                {permLabels.map(([permKey, label]) => (
                  <tr key={permKey}>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200">{label}</td>
                    {editableRoles.map((role) => (
                      <td key={role} className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!isOwner}
                          checked={server.rolePermissions[role][permKey]}
                          aria-label={`${role} can ${label}`}
                          onChange={(e) =>
                            updateRolePermission(server.id, role, permKey, e.target.checked)
                          }
                          className="h-4 w-4 accent-[#4656e0] cursor-pointer disabled:opacity-50"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {isOwner && (
          <div className="pt-4 border-t border-slate-200 dark:border-[#242834] flex items-center justify-between gap-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Permanently delete this server and all channel messages.
            </div>
            <button
              type="button"
              onClick={() => {
                deleteServer(server.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Server</span>
            </button>
          </div>
        )}
      </div>
    </ModalShell>
  );
}

export function NewDMModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { publicUsers, currentUser, openOrCreateDM } = useMessaging();
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!open || !currentUser) return null;

  const list = publicUsers.filter(
    (u) =>
      u.id !== currentUser.id &&
      (u.displayName.toLowerCase().includes(query.toLowerCase()) ||
        u.username.toLowerCase().includes(query.toLowerCase()))
  );

  return (
    <ModalShell title="Start Direct Message" onClose={onClose}>
      <div className="space-y-3">
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search registered users…"
          aria-label="Filter users"
          className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
        />
        <div className="space-y-1 max-h-72 overflow-y-auto">
          {list.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">No users matched.</p>
          ) : (
            list.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  const res = openOrCreateDM(u.id);
                  if (!res.ok) setError(res.error || 'Cannot start DM.');
                  else onClose();
                }}
                className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-[#252934] text-left"
              >
                <Avatar name={u.displayName} src={u.avatarUrl} color={u.avatarColor} size="sm" presence={u.presence} />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{u.displayName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">@{u.username}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </ModalShell>
  );
}

export function NewGroupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { publicUsers, currentUser, createGroupConversation } = useMessaging();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  if (!open || !currentUser) return null;

  const others = publicUsers.filter((u) => u.id !== currentUser.id);
  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = createGroupConversation(name, selected);
    if (!res.ok) {
      setError(res.error || 'Could not create group.');
      return;
    }
    setName('');
    setSelected([]);
    onClose();
  };

  return (
    <ModalShell title="New Group Conversation" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        <div>
          <label htmlFor="grp-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Group name
          </label>
          <input
            id="grp-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Weekend Synth Jam"
            className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div className="space-y-1 max-h-56 overflow-y-auto">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Select at least 2 members ({selected.length} selected)
          </div>
          {others.map((u) => {
            const active = selected.includes(u.id);
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => toggle(u.id)}
                className={`w-full flex items-center justify-between p-2 rounded-lg border text-left transition-colors ${
                  active
                    ? 'border-[#4656e0] bg-[#4656e0]/10 dark:border-[#5b6df6] dark:bg-[#5b6df6]/15'
                    : 'border-transparent hover:bg-slate-100 dark:hover:bg-[#252934]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={u.displayName} src={u.avatarUrl} color={u.avatarColor} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{u.displayName}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">@{u.username}</div>
                  </div>
                </div>
                {active && <Check className="h-4 w-4 text-[#4656e0] dark:text-[#8492ff]" />}
              </button>
            );
          })}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252934]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold">
            Create Group
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

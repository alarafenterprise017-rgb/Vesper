import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Copy,
  Database,
  Lock,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  Shield,
  Sun,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useMessaging } from '../store/messagingEngine';
import { validateAttachment } from '../utils/messagingLogic';
import { Avatar } from './Avatar';

type SettingsTab = 'profile' | 'account' | 'privacy' | 'notifications' | 'appearance' | 'backend';

const FIRESTORE_RULES_SNIPPET = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null; }
    function isSelf(uid) { return signedIn() && request.auth.uid == uid; }

    match /users/{userId} {
      allow read: if signedIn();
      allow create, update: if isSelf(userId);
      allow delete: if false;
    }

    match /usernames/{username} {
      allow read: if signedIn();
      allow create: if signedIn() && !exists(/databases/$(database)/documents/usernames/$(username))
        && request.resource.data.uid == request.auth.uid;
      allow update, delete: if false;
    }

    match /conversations/{convId} {
      allow read: if signedIn() && request.auth.uid in resource.data.memberIds;
      allow create: if signedIn() && request.auth.uid in request.resource.data.memberIds;
      allow update: if signedIn() && request.auth.uid in resource.data.memberIds;
      match /messages/{msgId} {
        allow read, create: if signedIn()
          && request.auth.uid in get(/databases/$(database)/documents/conversations/$(convId)).data.memberIds;
        allow update, delete: if signedIn() && resource.data.authorId == request.auth.uid;
      }
    }

    match /servers/{serverId} {
      allow read: if signedIn() && request.auth.uid in resource.data.memberIds;
      allow create: if signedIn() && request.resource.data.ownerId == request.auth.uid;
      allow update: if signedIn() && (
        request.auth.uid == resource.data.ownerId
        || request.auth.uid in resource.data.adminIds
      );
      match /channels/{channelId}/messages/{msgId} {
        allow read, create: if signedIn()
          && request.auth.uid in get(/databases/$(database)/documents/servers/$(serverId)).data.memberIds;
        allow update: if signedIn() && resource.data.authorId == request.auth.uid;
        allow delete: if signedIn() && (
          resource.data.authorId == request.auth.uid
          || request.auth.uid in get(/databases/$(database)/documents/servers/$(serverId)).data.moderatorIds
          || request.auth.uid in get(/databases/$(database)/documents/servers/$(serverId)).data.adminIds
          || request.auth.uid == get(/databases/$(database)/documents/servers/$(serverId)).data.ownerId
        );
      }
    }
  }
}`;

export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    currentUser,
    theme,
    setTheme,
    updateProfile,
    updatePassword,
    updateEmail,
    updatePrivacy,
    updateNotifications,
    requestEmailVerification,
    confirmEmailVerification,
    signOut,
    resetLocalWorkspace,
  } = useMessaging();

  const [tab, setTab] = useState<SettingsTab>('profile');

  // Profile form state
  const [displayName, setDisplayName] = useState(currentUser?.displayName ?? '');
  const [username, setUsername] = useState(currentUser?.username ?? '');
  const [statusMessage, setStatusMessage] = useState(currentUser?.statusMessage ?? '');
  const [bio, setBio] = useState(currentUser?.bio ?? '');
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Account form state
  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [emailPw, setEmailPw] = useState('');
  const [emailMsg, setEmailMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [issuedVerifyCode, setIssuedVerifyCode] = useState<string | null>(null);
  const [copiedRules, setCopiedRules] = useState(false);

  if (!open || !currentUser) return null;

  const handleAvatarUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateAttachment({ name: file.name, size: file.size, type: file.type });
    if (!check.valid || !file.type.startsWith('image/')) {
      setProfileMsg({ ok: false, text: check.error || 'Upload a PNG, JPEG, or WebP image under 350 KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const res = updateProfile({ avatarUrl: reader.result });
        setProfileMsg(res.ok ? { ok: true, text: 'Profile picture updated.' } : { ok: false, text: res.error || 'Failed.' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleProfileSave = (e: FormEvent) => {
    e.preventDefault();
    const res = updateProfile({ displayName, username, statusMessage, bio });
    setProfileMsg(res.ok ? { ok: true, text: 'Profile saved.' } : { ok: false, text: res.error || 'Could not save.' });
  };

  const handlePasswordSave = async (e: FormEvent) => {
    e.preventDefault();
    const res = await updatePassword(currPw, newPw);
    if (res.ok) {
      setCurrPw('');
      setNewPw('');
      setPwMsg({ ok: true, text: 'Password updated successfully.' });
    } else {
      setPwMsg({ ok: false, text: res.error || 'Failed to update password.' });
    }
  };

  const handleEmailSave = async (e: FormEvent) => {
    e.preventDefault();
    const res = await updateEmail(newEmail, emailPw);
    if (res.ok) {
      setNewEmail('');
      setEmailPw('');
      setIssuedVerifyCode(res.data?.verificationCode ?? null);
      setEmailMsg({ ok: true, text: 'Email changed. Please verify using the local code below.' });
    } else {
      setEmailMsg({ ok: false, text: res.error || 'Could not update email.' });
    }
  };

  const requestBrowserNotifications = async () => {
    if (typeof Notification === 'undefined') {
      updateNotifications({ desktopEnabled: false });
      return;
    }
    if (currentUser.notifications.desktopEnabled) {
      updateNotifications({ desktopEnabled: false });
      return;
    }
    const permission = await Notification.requestPermission();
    updateNotifications({ desktopEnabled: permission === 'granted' });
  };

  const navItems: Array<[SettingsTab, string, typeof User]> = [
    ['profile', 'Profile', User],
    ['account', 'Account & Security', Lock],
    ['privacy', 'Privacy', Shield],
    ['notifications', 'Notifications', Bell],
    ['appearance', 'Appearance', Palette],
    ['backend', 'Backend Setup', Database],
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="User settings"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full h-full sm:h-[82vh] sm:max-w-4xl sm:rounded-2xl border-0 sm:border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#171920] shadow-2xl flex flex-col sm:flex-row overflow-hidden">
        {/* Left nav */}
        <nav className="sm:w-56 shrink-0 bg-[#f4f6f9] dark:bg-[#13151b] border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-[#242834] p-3 flex sm:flex-col gap-1 overflow-x-auto">
          <div className="hidden sm:flex items-center justify-between px-2.5 pb-3 mb-2 border-b border-slate-200 dark:border-[#242834]">
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">Settings</span>
          </div>
          {navItems.map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-slate-200 dark:bg-[#252934] text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-[#1f232e]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
          <div className="hidden sm:block mt-auto pt-3 border-t border-slate-200 dark:border-[#242834]">
            <button
              type="button"
              onClick={() => {
                signOut();
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <LogOut className="h-4 w-4" />
              <span>Log Out</span>
            </button>
          </div>
        </nav>

        {/* Right content */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="h-14 px-5 border-b border-slate-200 dark:border-[#242834] flex items-center justify-between shrink-0">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {navItems.find(([id]) => id === tab)?.[1]}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#252934]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {tab === 'profile' && (
              <form onSubmit={handleProfileSave} className="space-y-5 max-w-lg">
                <div className="flex items-center gap-4">
                  <Avatar
                    name={currentUser.displayName}
                    src={currentUser.avatarUrl}
                    color={currentUser.avatarColor}
                    size="xl"
                    presence={currentUser.presence}
                  />
                  <div className="space-y-1.5">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2c3140] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#252934] cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Change picture</span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAvatarUpload} />
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">PNG, JPEG, or WebP up to 350 KB</p>
                  </div>
                </div>

                {profileMsg && (
                  <p className={`text-xs font-medium ${profileMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {profileMsg.text}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="prof-display" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Display name</label>
                    <input
                      id="prof-display"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="prof-user" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Unique username</label>
                    <input
                      id="prof-user"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="prof-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Personal status</label>
                  <input
                    id="prof-status"
                    type="text"
                    value={statusMessage}
                    onChange={(e) => setStatusMessage(e.target.value)}
                    placeholder="What are you working on?"
                    className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="prof-bio" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Bio</label>
                  <textarea
                    id="prof-bio"
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white resize-none"
                  />
                </div>

                <button type="submit" className="px-4 py-2 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold">
                  Save Profile
                </button>
              </form>
            )}

            {tab === 'account' && (
              <div className="space-y-6 max-w-lg">
                <div className="rounded-xl border border-slate-200 dark:border-[#2c3140] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Current email</span>
                    <span className={`text-xs font-semibold ${currentUser.emailVerified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {currentUser.emailVerified ? 'Verified' : 'Unverified'}
                    </span>
                  </div>
                  <div className="text-sm font-mono text-slate-900 dark:text-white">{currentUser.email}</div>
                  {!currentUser.emailVerified && (
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const res = requestEmailVerification();
                          if (res.ok && res.data) setIssuedVerifyCode(res.data.code);
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2c3140] text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        Issue Verification Code
                      </button>
                      {issuedVerifyCode && (
                        <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
                          Code: {issuedVerifyCode}
                        </span>
                      )}
                      <input
                        type="text"
                        value={verifyCode}
                        onChange={(e) => setVerifyCode(e.target.value)}
                        placeholder="6-digit code"
                        className="w-28 rounded-md border border-slate-300 dark:border-[#2c3140] dark:bg-[#111318] px-2 py-1 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => confirmEmailVerification(verifyCode)}
                        className="px-2.5 py-1 rounded-md bg-[#4656e0] text-white text-xs font-semibold"
                      >
                        Confirm
                      </button>
                    </div>
                  )}
                </div>

                <form onSubmit={handleEmailSave} className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#242834]">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">Change email address</h3>
                  {emailMsg && (
                    <p className={`text-xs ${emailMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {emailMsg.text}
                    </p>
                  )}
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="New email address"
                    className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  <input
                    type="password"
                    required
                    value={emailPw}
                    onChange={(e) => setEmailPw(e.target.value)}
                    placeholder="Confirm current password"
                    className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold">
                    Update Email
                  </button>
                </form>

                <form onSubmit={handlePasswordSave} className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#242834]">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">Change password</h3>
                  {pwMsg && (
                    <p className={`text-xs ${pwMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {pwMsg.text}
                    </p>
                  )}
                  <input
                    type="password"
                    required
                    value={currPw}
                    onChange={(e) => setCurrPw(e.target.value)}
                    placeholder="Current password"
                    className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  <input
                    type="password"
                    required
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    placeholder="New password (min 8 chars, letter & number)"
                    className="w-full rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] text-white text-xs font-semibold">
                    Update Password
                  </button>
                </form>
              </div>
            )}

            {tab === 'privacy' && (
              <div className="space-y-4 max-w-lg">
                <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-200 dark:border-[#242834]">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">Direct messages</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Choose who can start a new DM with you.</div>
                  </div>
                  <select
                    value={currentUser.privacy.allowDirectMessagesFrom}
                    onChange={(e) =>
                      updatePrivacy({
                        allowDirectMessagesFrom: e.target.value as 'everyone' | 'server_members',
                      })
                    }
                    className="rounded-lg border border-slate-300 bg-white dark:border-[#2c3140] dark:bg-[#111318] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="server_members">Shared server members</option>
                  </select>
                </div>

                <label className="flex items-center justify-between gap-4 py-2 border-b border-slate-200 dark:border-[#242834] cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">Show online status</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Display your live presence indicator to others.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={currentUser.privacy.showOnlineStatus}
                    onChange={(e) => updatePrivacy({ showOnlineStatus: e.target.checked })}
                    className="h-4 w-4 accent-[#4656e0]"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">Send read receipts</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Let senders see when you have read their messages.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={currentUser.privacy.sendReadReceipts}
                    onChange={(e) => updatePrivacy({ sendReadReceipts: e.target.checked })}
                    className="h-4 w-4 accent-[#4656e0]"
                  />
                </label>
              </div>
            )}

            {tab === 'notifications' && (
              <div className="space-y-4 max-w-lg">
                <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-200 dark:border-[#242834]">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">Browser desktop notifications</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Show system alerts for incoming messages from other tabs.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={requestBrowserNotifications}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      currentUser.notifications.desktopEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 dark:border-[#2c3140] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {currentUser.notifications.desktopEnabled ? 'Enabled' : 'Enable'}
                  </button>
                </div>

                <label className="flex items-center justify-between gap-4 py-2 border-b border-slate-200 dark:border-[#242834] cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">Subtle sound chime</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Play a gentle tone when new messages arrive.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={currentUser.notifications.soundEnabled}
                    onChange={(e) => updateNotifications({ soundEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#4656e0]"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">Mentions only</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Suppress alerts except when someone mentions @{currentUser.username}.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={currentUser.notifications.mentionOnly}
                    onChange={(e) => updateNotifications({ mentionOnly: e.target.checked })}
                    className="h-4 w-4 accent-[#4656e0]"
                  />
                </label>
              </div>
            )}

            {tab === 'appearance' && (
              <div className="space-y-4 max-w-lg">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Switch between dark and light workspaces. Preferences save automatically.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      theme === 'dark'
                        ? 'border-[#5b6df6] bg-[#111318] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Moon className="h-5 w-5 mb-2" />
                    <div className="font-display text-sm font-semibold">Dark Mode</div>
                    <div className="text-xs opacity-70 mt-0.5">Cool slate charcoal canvas</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      theme === 'light'
                        ? 'border-[#4656e0] bg-[#f4f6f9] text-slate-900'
                        : 'border-slate-200 dark:border-[#2c3140] bg-white dark:bg-[#111318] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="h-5 w-5 mb-2" />
                    <div className="font-display text-sm font-semibold">Light Mode</div>
                    <div className="text-xs opacity-70 mt-0.5">Crisp neutral white canvas</div>
                  </button>
                </div>
              </div>
            )}

            {tab === 'backend' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-[#2c3140] dark:bg-[#111318] p-4 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Running in Local Workspace Mode
                  </div>
                  <p>
                    Firebase setup was declined, so Vesper is not connected to Firebase Auth, Cloud Firestore, or Firebase Storage. Instead, it persists encrypted password hashes, servers, channels, roles, and messages in browser storage with live cross-tab BroadcastChannel sync.
                  </p>
                  <p>
                    To migrate to Firebase later, create a Firebase project, enable Email/Password Auth, Cloud Firestore, and Storage, add your public web config in <span className="font-mono">firebase-config.ts</span>, and deploy the rules template below.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Firestore Security Rules Template
                    </h3>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(FIRESTORE_RULES_SNIPPET);
                        } catch {
                          // ignore
                        }
                        setCopiedRules(true);
                        setTimeout(() => setCopiedRules(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2c3140] text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      {copiedRules ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedRules ? 'Copied' : 'Copy rules'}</span>
                    </button>
                  </div>
                  <pre className="rounded-xl border border-slate-200 bg-slate-950 text-slate-200 dark:border-[#2c3140] p-4 text-[11px] font-mono overflow-x-auto leading-relaxed">
                    {FIRESTORE_RULES_SNIPPET}
                  </pre>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-[#242834] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Restore the original seeded workspace and clear local changes.
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await resetLocalWorkspace();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 dark:border-rose-900/60 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Reset Local Workspace</span>
                  </button>
                </div>
              </div>
            )}

            <div className="sm:hidden pt-4 border-t border-slate-200 dark:border-[#242834]">
              <button
                type="button"
                onClick={() => {
                  signOut();
                  onClose();
                }}
                className="w-full py-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

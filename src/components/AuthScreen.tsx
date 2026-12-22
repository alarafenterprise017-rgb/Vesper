import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Mail, MessageSquare, Moon, Sun, ShieldCheck } from 'lucide-react';
import { useMessaging } from '../store/messagingEngine';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../data/seedData';

type AuthView = 'signin' | 'signup' | 'forgot' | 'reset';

interface AuthScreenProps {
  onVerificationPending?: (code: string) => void;
}

export function AuthScreen({ onVerificationPending }: AuthScreenProps) {
  const { signIn, signUp, requestPasswordReset, confirmPasswordReset, theme, toggleTheme } = useMessaging();
  const [view, setView] = useState<AuthView>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Fields
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const clearFeedback = () => {
    setError(null);
    setNotice(null);
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const res = await signIn(identifier, password);
      if (!res.ok) setError(res.error || 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const res = await signUp({ email, password, username, displayName });
      if (!res.ok) {
        setError(res.error || 'Could not create account.');
      } else if (res.data?.verificationCode && onVerificationPending) {
        onVerificationPending(res.data.verificationCode);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const res = requestPasswordReset(resetEmail);
    if (!res.ok) {
      setError(res.error || 'Could not generate reset code.');
      return;
    }
    if (res.data) {
      setIssuedCode(res.data.code);
      setResetEmail(res.data.email);
      setNotice(
        `Email delivery is not configured in local mode. Use your reset code below to set a new password.`
      );
      setView('reset');
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const res = await confirmPasswordReset(resetEmail, resetCode, newPassword);
      if (!res.ok) {
        setError(res.error || 'Could not reset password.');
        return;
      }
      setNotice('Password updated. Sign in with your new password.');
      setIdentifier(resetEmail);
      setPassword('');
      setIssuedCode(null);
      setResetCode('');
      setNewPassword('');
      setView('signin');
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = () => {
    clearFeedback();
    setView('signin');
    setIdentifier(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
  };

  return (
    <div className="min-h-screen w-full bg-[#f4f6f9] text-slate-900 dark:bg-[#111318] dark:text-slate-100 flex flex-col">
      {/* Top minimal bar */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-[#242834]">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#4656e0] dark:bg-[#5b6df6] flex items-center justify-center text-white">
            <MessageSquare className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight">Vesper</span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-[#1f232e] transition-colors whitespace-nowrap shrink-0"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>
      </header>

      {/* Main split layout */}
      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left editorial introduction */}
          <section className="lg:col-span-6 space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Direct messages · Group conversations · Servers & channels
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-slate-900 dark:text-white [text-wrap:balance]">
                Calm, structured messaging for teams and communities.
              </h1>
              <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-lg">
                Switch effortlessly between Discord-style server channels and fast direct messages with live cross-tab sync, role permissions, emoji reactions, and dark or light themes.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-[#242834]">
              <div className="pt-4">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Instant Local Sync
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Messages, reactions, edits, and typing states sync in real time across open browser tabs via BroadcastChannel.
                </p>
              </div>
              <div className="pt-4">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Role-Based Servers
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Organize channels into categories, generate invite codes, and manage Owner, Admin, Moderator, and Member permissions.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white/80 dark:border-[#2c3140] dark:bg-[#171920] p-4 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-[#4656e0] dark:text-[#7c8cff] shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">Local workspace mode.</span>{' '}
                Firebase setup was declined, so accounts, salted password hashes, and messages are persisted locally in this browser. Open Settings → Backend Setup anytime to review the Firestore schema and security rules.
              </div>
            </div>
          </section>

          {/* Right auth card */}
          <section className="lg:col-span-6 w-full max-w-md mx-auto lg:ml-auto">
            <div className="rounded-2xl border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#171920] p-6 sm:p-8 shadow-sm">
              {/* View switcher */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#111318] mb-6" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'signin'}
                  onClick={() => {
                    clearFeedback();
                    setView('signin');
                  }}
                  className={`flex-1 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    view === 'signin'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#252934] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'signup'}
                  onClick={() => {
                    clearFeedback();
                    setView('signup');
                  }}
                  className={`flex-1 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    view === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#252934] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  {notice}
                </div>
              )}

              {view === 'signin' && (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <label htmlFor="signin-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Email or username
                    </label>
                    <input
                      id="signin-id"
                      type="text"
                      required
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="maya@vesper.local or maya.lin"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4656e0] focus:outline-none focus:ring-2 focus:ring-[#4656e0]/20 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#5b6df6]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="signin-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          clearFeedback();
                          setResetEmail(identifier.includes('@') ? identifier : '');
                          setView('forgot');
                        }}
                        className="text-xs font-medium text-[#4656e0] hover:underline dark:text-[#8492ff]"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="signin-pw"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4656e0] focus:outline-none focus:ring-2 focus:ring-[#4656e0]/20 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#5b6df6]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-[#4656e0] hover:bg-[#3947c7] dark:bg-[#5b6df6] dark:hover:bg-[#4b5be0] text-white font-semibold text-sm py-2.5 px-4 transition-colors disabled:opacity-60"
                  >
                    {busy ? 'Signing in…' : 'Sign In'}
                  </button>

                  <div className="pt-4 border-t border-slate-200 dark:border-[#2c3140] flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                      Seeded account: <span className="font-mono text-slate-700 dark:text-slate-200">{DEMO_EMAIL}</span>
                    </div>
                    <button
                      type="button"
                      onClick={fillDemo}
                      className="text-xs font-semibold text-[#4656e0] hover:underline dark:text-[#8492ff] whitespace-nowrap shrink-0"
                    >
                      Fill credentials
                    </button>
                  </div>
                </form>
              )}

              {view === 'signup' && (
                <form onSubmit={handleSignUp} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="signup-display" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Display name
                      </label>
                      <input
                        id="signup-display"
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4656e0] focus:outline-none focus:ring-2 focus:ring-[#4656e0]/20 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white dark:placeholder:text-slate-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="signup-username" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Unique username
                      </label>
                      <input
                        id="signup-username"
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="alex.rivera"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#4656e0] focus:outline-none focus:ring-2 focus:ring-[#4656e0]/20 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white dark:placeholder:text-slate-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signup-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Email address
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4656e0] focus:outline-none focus:ring-2 focus:ring-[#4656e0]/20 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="signup-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Password
                    </label>
                    <input
                      id="signup-pw"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars, include letter & number"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4656e0] focus:outline-none focus:ring-2 focus:ring-[#4656e0]/20 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-[#4656e0] hover:bg-[#3947c7] dark:bg-[#5b6df6] dark:hover:bg-[#4b5be0] text-white font-semibold text-sm py-2.5 px-4 transition-colors disabled:opacity-60"
                  >
                    {busy ? 'Creating account…' : 'Create Account'}
                  </button>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center leading-relaxed">
                    New accounts receive an inline email verification code because external email delivery is not configured in local mode.
                  </p>
                </form>
              )}

              {view === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                    <Mail className="h-4 w-4 text-[#4656e0] dark:text-[#7c8cff]" />
                    <h2 className="font-display text-sm font-semibold">Reset your password</h2>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Enter your registered email address to generate a temporary 6-digit password reset code.
                  </p>
                  <div>
                    <label htmlFor="forgot-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Email address
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="maya@vesper.local"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white focus:border-[#4656e0] focus:outline-none focus:ring-2 focus:ring-[#4656e0]/20"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#4656e0] hover:bg-[#3947c7] dark:bg-[#5b6df6] dark:hover:bg-[#4b5be0] text-white font-semibold text-sm py-2.5 px-4 transition-colors"
                  >
                    Generate Reset Code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setView('signin');
                    }}
                    className="w-full text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white py-1"
                  >
                    Back to Sign In
                  </button>
                </form>
              )}

              {view === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4">
                  <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                    <KeyRound className="h-4 w-4 text-[#4656e0] dark:text-[#7c8cff]" />
                    <h2 className="font-display text-sm font-semibold">Enter reset code</h2>
                  </div>
                  {issuedCode && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 dark:border-[#2c3140] dark:bg-[#111318] px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
                      <span>Local reset code:</span>
                      <span className="font-mono font-semibold text-sm tracking-widest text-slate-900 dark:text-white">
                        {issuedCode}
                      </span>
                    </div>
                  )}
                  <div>
                    <label htmlFor="reset-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      6-digit code
                    </label>
                    <input
                      id="reset-code"
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="123456"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tracking-wider text-slate-900 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-newpw" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      New password
                    </label>
                    <input
                      id="reset-newpw"
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 chars, include letter & number"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-[#2c3140] dark:bg-[#111318] dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-[#4656e0] hover:bg-[#3947c7] dark:bg-[#5b6df6] dark:hover:bg-[#4b5be0] text-white font-semibold text-sm py-2.5 px-4 transition-colors"
                  >
                    Update Password
                  </button>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

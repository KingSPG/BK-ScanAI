import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { BkLogo } from './BkLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface AuthPageProps {
  initialMode?: 'signin' | 'signup';
  lang?: 'en' | 'bn';
  registrationEnabled?: boolean;
  maintenanceMode?: boolean;
  onBackToHome: () => void;
  onAuthenticated: () => void;
}

export function AuthPage({
  initialMode = 'signin',
  lang = 'en',
  registrationEnabled = true,
  maintenanceMode = false,
  onBackToHome,
  onAuthenticated,
}: AuthPageProps) {
  const {
    user,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAgreed, setTermsAgreed] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setLocalError(null);
    clearAuthError();
  }, [initialMode, clearAuthError]);

  useEffect(() => {
    if (user) {
      onAuthenticated();
    }
  }, [user, onAuthenticated]);

  const switchMode = (nextMode: 'signin' | 'signup') => {
    setMode(nextMode);
    setForgotMode(false);
    setResetSent(false);
    setLocalError(null);
    clearAuthError();
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    setSubmitting(true);
    const ok = await signInWithGoogle();
    setSubmitting(false);
    if (ok) onAuthenticated();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError(
        lang === 'bn' ? 'একটি সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid work email address.'
      );
      return;
    }

    if (forgotMode) {
      setSubmitting(true);
      const ok = await resetPassword(cleanEmail);
      setSubmitting(false);
      if (ok) setResetSent(true);
      return;
    }

    if (password.length < 6) {
      setLocalError(
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be at least 6 characters long.'
      );
      return;
    }

    if (mode === 'signup') {
      if (!registrationEnabled) {
        setLocalError(
          lang === 'bn'
            ? 'নতুন অ্যাকাউন্ট নিবন্ধন সাময়িকভাবে বন্ধ আছে।'
            : 'New account registrations are currently paused by the administrator.'
        );
        return;
      }
      if (!name.trim()) {
        setLocalError(lang === 'bn' ? 'আপনার পূর্ণ নাম লিখুন।' : 'Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError(
          lang === 'bn' ? 'পাসওয়ার্ড দুটি মিলছে না।' : 'Passwords do not match.'
        );
        return;
      }
      if (!termsAgreed) {
        setLocalError(
          lang === 'bn'
            ? 'অনুগ্রহ করে শর্তাবলী ও গোপনীয়তা নীতি মেনে নিন।'
            : 'Please agree to the Terms of Service and Privacy Policy.'
        );
        return;
      }
    }

    setSubmitting(true);
    const ok =
      mode === 'signin'
        ? await signInWithEmail(cleanEmail, password)
        : await signUpWithEmail(cleanEmail, password, name.trim());
    setSubmitting(false);

    if (ok) {
      onAuthenticated();
    }
  };

  const activeError = localError || authError;

  return (
    <div className="min-h-screen bg-[#F0F5FF] text-slate-900 dark:bg-[#03091E] dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-[1360px] flex-col lg:grid lg:grid-cols-12">
        {/* Left Enterprise Showcase Column */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#040C24] via-[#071848] to-[#0A246A] p-12 text-white lg:col-span-5 lg:flex">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#00A3FF]/20 blur-[100px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#0066FF]/25 blur-[100px]"
          />

          <div className="relative">
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'হোম পেজে ফিরে যান' : 'Back to Homepage'}</span>
            </button>

            <div className="mt-10">
              <BkLogo size={40} lightText subtitle="Document Intelligence Platform" />
            </div>

            <h1 className="mt-8 font-display text-3xl font-extrabold leading-tight text-white">
              {mode === 'signin'
                ? lang === 'bn'
                  ? 'আপনার ডকুমেন্ট ওয়ার্কস্পেসে স্বাগতম'
                  : 'Welcome Back to BK ScanAI Workspace'
                : lang === 'bn'
                ? 'এআই ডকুমেন্ট ইন্টেলিজেন্স অ্যাকাউন্ট খুলুন'
                : 'Start Automating Documents in Seconds'}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              {lang === 'bn'
                ? 'পিডিএফ, স্ক্যান, ছবি এবং এক্সেল ফাইল থেকে নিখুঁতভাবে তথ্য সংগ্রহ, হিসাব যাচাই এবং ক্রস-ভেরিফিকেশন করুন।'
                : 'Process invoices, multi-sheet spreadsheets, and 1,000+ page financial PDFs with real-time validation and Cloud SQL persistence.'}
            </p>
          </div>

          <div className="relative space-y-4">
            {[
              {
                title: 'Google OAuth & Email Auth',
                desc: 'One-click Google Workspace sign-in or encrypted work email credentials.',
              },
              {
                title: 'Cloud SQL PostgreSQL Isolation',
                desc: 'Every extracted document and audit log is isolated per authenticated account.',
              },
              {
                title: '99.9% Anti-Hallucination Accuracy',
                desc: 'Strict schema enforcement flags missing or illegible fields for quick review.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
              >
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#00E5FF]" />
                <div>
                  <div className="text-xs font-bold text-white">{item.title}</div>
                  <div className="mt-0.5 text-[11px] text-slate-300">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Sign In / Sign Up Form Column */}
        <div className="flex flex-1 flex-col justify-center px-5 py-10 sm:px-10 lg:col-span-7 lg:px-20">
          <div className="mx-auto w-full max-w-md">
            {/* Mobile Back + Logo */}
            <div className="mb-8 flex items-center justify-between lg:hidden">
              <BkLogo size={32} lightText={false} />
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Home</span>
              </button>
            </div>

            <div className="rounded-3xl border border-slate-200/90 bg-white p-7 shadow-xl dark:border-slate-800 dark:bg-[#071336] sm:p-9">
              {/* Header */}
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-[#0066FF] dark:bg-blue-950/60 dark:text-[#00E5FF]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {forgotMode
                      ? 'Password Recovery'
                      : mode === 'signin'
                      ? 'Sign In Page'
                      : 'Sign Up Page'}
                  </span>
                </div>
                <h2 className="mt-3 font-display text-2xl font-black text-slate-900 dark:text-white">
                  {forgotMode
                    ? lang === 'bn'
                      ? 'পাসওয়ার্ড রিসেট করুন'
                      : 'Reset Your Password'
                    : mode === 'signin'
                    ? lang === 'bn'
                      ? 'সাইন ইন করুন'
                      : 'Sign In to Your Account'
                    : lang === 'bn'
                    ? 'নতুন অ্যাকাউন্ট তৈরি করুন'
                    : 'Create Your Free Account'}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {forgotMode
                    ? 'Enter your registered email to receive a password reset link.'
                    : mode === 'signin'
                    ? 'Use your Google account or work email & password to enter your dashboard.'
                    : 'Register with Google or email to access OCR extraction, validation, and analytics.'}
                </p>
              </div>

              {/* Dedicated Sign In / Sign Up Switcher */}
              {!forgotMode && (
                <div className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className={`rounded-lg py-2.5 text-xs font-bold transition-all ${
                      mode === 'signin'
                        ? 'bg-white text-[#0066FF] shadow-xs dark:bg-[#0A2260] dark:text-[#00E5FF]'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {lang === 'bn' ? 'সাইন ইন' : 'Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className={`rounded-lg py-2.5 text-xs font-bold transition-all ${
                      mode === 'signup'
                        ? 'bg-white text-[#0066FF] shadow-xs dark:bg-[#0A2260] dark:text-[#00E5FF]'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {lang === 'bn' ? 'সাইন আপ' : 'Sign Up'}
                  </button>
                </div>
              )}

              {maintenanceMode && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Scheduled maintenance mode is active. Uploads are temporarily paused.</span>
                </div>
              )}

              {!registrationEnabled && mode === 'signup' && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'নতুন রেজিস্ট্রেশন সাময়িকভাবে বন্ধ আছে। বিদ্যমান অ্যাকাউন্ট দিয়ে সাইন ইন করুন।'
                      : 'New account sign-ups are currently paused. Please sign in with an existing account.'}
                  </span>
                </div>
              )}

              {/* Error or Reset Success Feedback */}
              {activeError && (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{activeError}</span>
                </div>
              )}

              {resetSent && (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Password reset instructions have been sent to {email}.</span>
                </div>
              )}

              {/* 1. Google Login Option */}
              {!forgotMode && (
                <>
                  <button
                    type="button"
                    disabled={submitting || (!registrationEnabled && mode === 'signup')}
                    onClick={handleGoogleLogin}
                    className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white py-3 text-xs font-bold text-slate-800 shadow-2xs transition-all hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>
                      {mode === 'signin'
                        ? lang === 'bn'
                          ? 'গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন'
                          : 'Sign In with Google'
                        : lang === 'bn'
                        ? 'গুগল অ্যাকাউন্ট দিয়ে সাইন আপ করুন'
                        : 'Sign Up with Google'}
                    </span>
                  </button>

                  <div className="relative my-5">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                    </div>
                    <div className="relative flex justify-center text-xs text-slate-400">
                      <span className="bg-white px-3 dark:bg-[#071336]">
                        {lang === 'bn' ? 'অথবা ইমেইল ব্যবহার করুন' : 'or continue with email'}
                      </span>
                    </div>
                  </div>
                </>
              )}

              {/* 2. Email & Password Form */}
              <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
                {!forgotMode && mode === 'signup' && (
                  <>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        {lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                      </label>
                      <div className="relative mt-1">
                        <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Delowar Hossen"
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        {lang === 'bn' ? 'প্রতিষ্ঠানের নাম (ঐচ্ছিক)' : 'Organization (Optional)'}
                      </label>
                      <div className="relative mt-1">
                        <Building2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          placeholder="e.g. Apex Global Finance"
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'bn' ? 'ইমেইল ঠিকানা' : 'Email Address'}
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {!forgotMode && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setForgotMode(true);
                            setLocalError(null);
                            clearAuthError();
                          }}
                          className="text-[11px] font-semibold text-[#0066FF] hover:underline dark:text-sky-400"
                        >
                          {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                        </button>
                      )}
                    </div>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {!forgotMode && mode === 'signup' && (
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {!forgotMode && mode === 'signup' && (
                  <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={termsAgreed}
                      onChange={(e) => setTermsAgreed(e.target.checked)}
                      className="rounded-xs accent-[#0066FF]"
                    />
                    <span>I accept the Terms of Service &amp; Enterprise Privacy Policy</span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={submitting || (!registrationEnabled && mode === 'signup' && !forgotMode)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0066FF] py-3 text-xs font-bold text-white shadow-md shadow-[#0066FF]/25 transition-all hover:bg-[#0052D6] disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? 'Please wait...'
                      : forgotMode
                      ? 'Send Password Reset Email'
                      : mode === 'signin'
                      ? lang === 'bn'
                        ? 'ইমেইল দিয়ে সাইন ইন করুন'
                        : 'Sign In with Email'
                      : lang === 'bn'
                      ? 'নতুন অ্যাকাউন্ট খুলুন'
                      : 'Create Account'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {/* Footer Toggle */}
              <div className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {forgotMode ? (
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="font-bold text-[#0066FF] hover:underline dark:text-sky-400"
                  >
                    ← Back to Sign In
                  </button>
                ) : mode === 'signin' ? (
                  <span>
                    {lang === 'bn' ? 'কোনো অ্যাকাউন্ট নেই?' : "Don't have an account?"}{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-bold text-[#0066FF] hover:underline dark:text-sky-400"
                    >
                      {lang === 'bn' ? 'সাইন আপ করুন' : 'Sign Up'}
                    </button>
                  </span>
                ) : (
                  <span>
                    {lang === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে?' : 'Already have an account?'}{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="font-bold text-[#0066FF] hover:underline dark:text-sky-400"
                    >
                      {lang === 'bn' ? 'সাইন ইন করুন' : 'Sign In'}
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

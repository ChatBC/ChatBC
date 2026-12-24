import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquareText,
  Phone,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { compressImageFile } from '../lib/media';
import type { AuthMode, Language } from '../types';
import { LanguageToggle } from './LanguageToggle';
import { ThemeToggle } from './ThemeToggle';

export interface AuthSubmitPayload {
  name: string;
  email: string;
  password: string;
  rememberMe: boolean;
  avatarDataUrl: string | null;
}

interface AuthScreenProps {
  authMode: AuthMode;
  submitting: boolean;
  error: string | null;
  isDark: boolean;
  lang: Language;
  t: TranslationDict;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onModeChange: (mode: AuthMode) => void;
  onClearError: () => void;
  onSubmit: (payload: AuthSubmitPayload) => void;
  onGoogleSignIn?: () => void;
}

export function AuthScreen({
  authMode,
  submitting,
  error,
  isDark,
  lang,
  t,
  onToggleTheme,
  onToggleLanguage,
  onModeChange,
  onClearError,
  onSubmit,
  onGoogleSignIn,
}: AuthScreenProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const isSignUp = authMode === 'signup';
  const activeError = localError || error;

  const strength = useMemo(() => {
    const hasMinLen = password.length >= 6;
    const hasLetterAndNum = /[A-Za-z]/.test(password) && /\d/.test(password);
    const hasUpperOrSymbol = /[A-Z]/.test(password) || /[^A-Za-z0-9]/.test(password);
    const isLong = password.length >= 10;

    let score = 0;
    if (hasMinLen) score += 1;
    if (hasLetterAndNum) score += 1;
    if (hasUpperOrSymbol) score += 1;
    if (isLong) score += 1;

    let label: string = t.strengthWeak;
    let barColor = 'bg-rose-500';
    let textColor = 'text-rose-600 dark:text-rose-400';

    if (score >= 4) {
      label = t.strengthVeryStrong;
      barColor = 'bg-emerald-500';
      textColor = 'text-emerald-600 dark:text-emerald-400';
    } else if (score === 3) {
      label = t.strengthStrong;
      barColor = 'bg-[#1877F2]';
      textColor = 'text-[#1877F2] dark:text-blue-400';
    } else if (score === 2) {
      label = t.strengthFair;
      barColor = 'bg-amber-500';
      textColor = 'text-amber-600 dark:text-amber-400';
    }

    return { score, label, barColor, textColor, hasMinLen, hasLetterAndNum, hasUpperOrSymbol };
  }, [password, t.strengthFair, t.strengthStrong, t.strengthVeryStrong, t.strengthWeak]);

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const clearErrors = () => {
    if (localError) setLocalError(null);
    if (error) onClearError();
  };

  const switchMode = (mode: AuthMode) => {
    clearErrors();
    setConfirmPassword('');
    onModeChange(mode);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (isSignUp && cleanName.length < 2) {
      setLocalError(
        lang === 'bn'
          ? 'কমপক্ষে ২ অক্ষরের পুরো নাম দিন'
          : 'Please enter your full name (at least 2 characters)'
      );
      return;
    }

    const isAdminUser =
      !isSignUp &&
      (cleanEmail.toLowerCase() === 'zilani' ||
        cleanEmail.toLowerCase() === 'admin@chatbc.local');

    if (!isAdminUser && (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail))) {
      setLocalError(
        lang === 'bn' ? 'সঠিক ইমেইল অ্যাড্রেস দিন' : 'Please enter a valid email address'
      );
      return;
    }

    if (isSignUp && password.length < 6) {
      setLocalError(
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'
          : 'Password must be at least 6 characters'
      );
      return;
    }

    if (isSignUp && password !== confirmPassword) {
      setLocalError(t.passwordsMismatch);
      return;
    }

    onSubmit({
      name: cleanName,
      email: cleanEmail,
      password,
      rememberMe,
      avatarDataUrl: isSignUp ? avatarDataUrl : null,
    });
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 400, 0.85);
      setAvatarDataUrl(compressed.dataUrl);
      clearErrors();
    } catch {
      setLocalError(t.toastAvatarPrepErr);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-slate-950 text-[#050505] dark:text-slate-100 flex flex-col transition-colors">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <span className="text-xl font-bold tracking-tight text-[#1877F2] whitespace-nowrap shrink-0 flex items-center gap-2">
          <MessageSquareText className="w-6 h-6" aria-hidden="true" />
          {t.brand}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <LanguageToggle lang={lang} onToggle={onToggleLanguage} />
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} t={t} />
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
            <h1 className="text-3xl sm:text-5xl font-bold text-[#050505] dark:text-white leading-tight tracking-tight [text-wrap:balance]">
              {t.authHeadline}
            </h1>
            <p className="text-sm sm:text-base text-[#65676B] dark:text-slate-400 leading-relaxed max-w-xl mx-auto lg:mx-0">
              {t.authSubtitle}
            </p>

            <div className="hidden sm:grid grid-cols-3 gap-4 pt-2 max-w-xl mx-auto lg:mx-0">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-4 text-left space-y-1.5">
                <ShieldCheck className="w-5 h-5 text-[#1877F2]" aria-hidden="true" />
                <p className="text-xs font-semibold text-[#050505] dark:text-slate-100">
                  {t.authFeature1Title}
                </p>
                <p className="text-[11px] text-[#65676B] dark:text-slate-400 leading-snug">
                  {t.authFeature1Desc}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-4 text-left space-y-1.5">
                <MessageCircle className="w-5 h-5 text-[#1877F2]" aria-hidden="true" />
                <p className="text-xs font-semibold text-[#050505] dark:text-slate-100">
                  {t.authFeature2Title}
                </p>
                <p className="text-[11px] text-[#65676B] dark:text-slate-400 leading-snug">
                  {t.authFeature2Desc}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-4 text-left space-y-1.5">
                <Phone className="w-5 h-5 text-[#1877F2]" aria-hidden="true" />
                <p className="text-xs font-semibold text-[#050505] dark:text-slate-100">
                  {t.authFeature3Title}
                </p>
                <p className="text-[11px] text-[#65676B] dark:text-slate-400 leading-snug">
                  {t.authFeature3Desc}
                </p>
              </div>
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="lg:col-span-6 w-full max-w-[448px] mx-auto lg:ml-auto lg:mr-0">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[#1877F2] dark:text-blue-400">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold">{t.authInstantAccess}</span>
                </div>
                <h2 className="text-lg font-bold text-[#050505] dark:text-slate-100">
                  {isSignUp ? t.authCreateTitle : t.authLoginTitle}
                </h2>
                <p className="text-xs text-[#65676B] dark:text-slate-400">
                  {t.authPermissionNote}
                </p>
              </div>

              {/* Segmented Mode Switcher */}
              <div className="flex rounded-xl bg-[#F0F2F5] dark:bg-slate-800 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`flex-1 min-h-[40px] rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    !isSignUp
                      ? 'bg-white dark:bg-slate-900 text-[#1877F2] dark:text-blue-400 shadow-xs'
                      : 'text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-200'
                  }`}
                >
                  {t.tabLogin}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`flex-1 min-h-[40px] rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    isSignUp
                      ? 'bg-white dark:bg-slate-900 text-[#1877F2] dark:text-blue-400 shadow-xs'
                      : 'text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-200'
                  }`}
                >
                  {t.tabSignUp}
                </button>
              </div>

              <form onSubmit={handleFormSubmit} className="space-y-3" noValidate>
                {/* Name input (required on Sign Up, optional match on Login) */}
                <div className="relative">
                  <User
                    className="w-4 h-4 text-[#65676B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clearErrors();
                    }}
                    placeholder={isSignUp ? t.namePlaceholder : t.nameLoginPlaceholder}
                    autoComplete="name"
                    required={isSignUp}
                    maxLength={60}
                    className="w-full min-h-[46px] pl-10 pr-4 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] transition-colors"
                  />
                </div>

                {/* Email input */}
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#65676B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type={isSignUp ? 'email' : 'text'}
                    inputMode="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearErrors();
                    }}
                    placeholder={isSignUp ? t.emailPlaceholder : t.loginIdentifierPlaceholder}
                    autoComplete={isSignUp ? 'email' : 'username'}
                    required
                    className="w-full min-h-[46px] pl-10 pr-4 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] transition-colors"
                  />
                </div>

                {/* Password input with show/hide toggle */}
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-[#65676B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearErrors();
                    }}
                    placeholder={t.passwordPlaceholder}
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    required
                    minLength={isSignUp ? 6 : 1}
                    className="w-full min-h-[46px] pl-10 pr-11 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t.hidePasswordAria : t.showPasswordAria}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#65676B] dark:text-slate-400 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 cursor-pointer transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Live Password Strength Meter (Sign Up) */}
                {isSignUp && password.length > 0 && (
                  <div className="px-1 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#65676B] dark:text-slate-400">{t.strengthLabel}</span>
                      <span className={`font-semibold ${strength.textColor}`}>{strength.label}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((seg) => (
                        <div
                          key={seg}
                          className={`h-1.5 rounded-full transition-colors ${
                            seg <= strength.score
                              ? strength.barColor
                              : 'bg-[#E4E6EB] dark:bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-[11px]">
                      <span
                        className={`flex items-center gap-1 ${
                          strength.hasMinLen
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#65676B] dark:text-slate-500'
                        }`}
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        {t.ruleMinLen}
                      </span>
                      <span
                        className={`flex items-center gap-1 ${
                          strength.hasLetterAndNum
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#65676B] dark:text-slate-500'
                        }`}
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        {t.ruleNumber}
                      </span>
                      <span
                        className={`flex items-center gap-1 ${
                          strength.hasUpperOrSymbol
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#65676B] dark:text-slate-500'
                        }`}
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        {t.ruleSymbolOrCase}
                      </span>
                    </div>
                  </div>
                )}

                {/* Confirm Password (Sign Up) */}
                {isSignUp && (
                  <div className="space-y-1">
                    <div className="relative">
                      <Lock
                        className="w-4 h-4 text-[#65676B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          clearErrors();
                        }}
                        placeholder={t.confirmPasswordPlaceholder}
                        autoComplete="new-password"
                        required
                        className={`w-full min-h-[46px] pl-10 pr-10 bg-[#F5F6F7] dark:bg-slate-800 border rounded-xl text-sm text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 transition-colors ${
                          passwordsMismatch
                            ? 'border-rose-400 dark:border-rose-600'
                            : passwordsMatch
                              ? 'border-emerald-500 dark:border-emerald-600'
                              : 'border-[#D0D3D8] dark:border-slate-700 focus:border-[#1877F2]'
                        }`}
                      />
                      {passwordsMatch && (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-500 absolute right-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                      )}
                      {passwordsMismatch && (
                        <AlertCircle
                          className="w-4 h-4 text-rose-500 absolute right-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    {passwordsMismatch && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 px-1">
                        {t.passwordsMismatch}
                      </p>
                    )}
                    {passwordsMatch && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 px-1">
                        {t.passwordsMatch}
                      </p>
                    )}
                  </div>
                )}

                {/* Optional Real Profile Photo Upload (Sign Up) */}
                {isSignUp && (
                  <div className="cb-auth-photo-row">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      className="cb-hidden-input"
                      onChange={handlePhotoSelected}
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => photoInputRef.current?.click()}
                      className="cb-auth-photo-trigger"
                    >
                      {avatarDataUrl ? (
                        <img
                          src={avatarDataUrl}
                          alt={name || t.optionalProfilePhoto}
                          className="cb-auth-photo-thumb"
                        />
                      ) : (
                        <span className="cb-auth-photo-icon">
                          <Camera className="w-4 h-4" aria-hidden="true" />
                        </span>
                      )}
                      <span className="cb-auth-photo-text">
                        <strong>{avatarDataUrl ? t.changePhotoInstant : t.chooseRealPhoto}</strong>
                        <span>{t.optionalProfilePhoto}</span>
                      </span>
                    </button>
                    {avatarDataUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarDataUrl(null)}
                        aria-label={t.removePhoto}
                        className="cb-auth-photo-remove"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}

                {/* Keep me signed in (Login) */}
                {!isSignUp && (
                  <label className="flex items-center gap-2 text-xs text-[#65676B] dark:text-slate-400 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#1877F2] cursor-pointer"
                    />
                    <span>{t.rememberMeLabel}</span>
                  </label>
                )}

                {/* Inline Error Alert */}
                {activeError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-[#991B1B] dark:text-red-300"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{activeError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  {isSignUp ? t.submitSignUp : t.submitLogin}
                </button>
              </form>

              {onGoogleSignIn && (
                <>
                  <div className="cb-auth-divider">
                    <span>{t.or}</span>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={onGoogleSignIn}
                    className="cb-google-btn"
                  >
                    <svg className="cb-google-icon" viewBox="0 0 24 24" aria-hidden="true">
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
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>{t.googleSignInBtn}</span>
                  </button>
                </>
              )}

              {/* Bottom Switch Link */}
              <div className="pt-2 border-t border-[#E4E6EB] dark:border-slate-800 text-center text-xs text-[#65676B] dark:text-slate-400">
                <span>{isSignUp ? t.authSwitchToLogin : t.authSwitchToSignUp}</span>{' '}
                <button
                  type="button"
                  onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}
                  className="font-bold text-[#1877F2] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {isSignUp ? t.authSwitchToLoginAction : t.authSwitchToSignUpAction}
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-[#65676B] dark:text-slate-500">
        {t.authFooter}
      </footer>
    </div>
  );
}

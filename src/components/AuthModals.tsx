import React, { useEffect, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  User,
  X,
} from 'lucide-react';
import signupCasinoBanner from '../assets/images/signup_casino_banner_1795425996566.jpg';
import { BrandLogo } from './BrandLogo';

const COUNTRY_OPTIONS = [
  { code: '+880', iso: 'BD', name: 'Bangladesh' },
  { code: '+91', iso: 'IN', name: 'India' },
  { code: '+92', iso: 'PK', name: 'Pakistan' },
  { code: '+971', iso: 'AE', name: 'UAE' },
  { code: '+60', iso: 'MY', name: 'Malaysia' },
  { code: '+65', iso: 'SG', name: 'Singapore' },
  { code: '+44', iso: 'GB', name: 'UK' },
  { code: '+1', iso: 'US', name: 'USA' },
] as const;

function CountryFlag({ iso }: { iso: string }) {
  switch (iso) {
    case 'BD':
      return (
        <span className="w-6 h-4 rounded-[2px] bg-[#006a4e] flex items-center justify-center shrink-0 border border-slate-200/70">
          <span className="w-2.5 h-2.5 rounded-full bg-[#f42a41]" />
        </span>
      );
    case 'IN':
      return (
        <span className="w-6 h-4 rounded-[2px] overflow-hidden flex flex-col shrink-0 border border-slate-200">
          <span className="flex-1 bg-[#ff9933]" />
          <span className="flex-1 bg-white flex items-center justify-center">
            <span className="w-1 h-1 rounded-full bg-[#000080]" />
          </span>
          <span className="flex-1 bg-[#138808]" />
        </span>
      );
    case 'PK':
      return (
        <span className="w-6 h-4 rounded-[2px] overflow-hidden flex shrink-0 border border-slate-200">
          <span className="w-1.5 bg-white" />
          <span className="flex-1 bg-[#01411c]" />
        </span>
      );
    case 'AE':
      return (
        <span className="w-6 h-4 rounded-[2px] overflow-hidden flex shrink-0 border border-slate-200">
          <span className="w-1.5 bg-[#ff0000]" />
          <span className="flex-1 flex flex-col">
            <span className="flex-1 bg-[#00732f]" />
            <span className="flex-1 bg-white" />
            <span className="flex-1 bg-black" />
          </span>
        </span>
      );
    default:
      return (
        <span className="w-6 h-4 rounded-[2px] bg-slate-800 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
          {iso}
        </span>
      );
  }
}

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
  );
}

interface LoginModalProps {
  siteName: string;
  logoUrl?: string;
  isOpen: boolean;
  onClose: () => void;
  onLogin: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onGoogleLogin: (extra?: {
    username?: string;
    mobile?: string;
    countryCode?: string;
    referCode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onForgotPassword: (
    identifier: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onSendResetOtp: (
    mobile: string,
    recaptchaContainer: HTMLElement
  ) => Promise<{
    ok: boolean;
    confirmationResult?: ConfirmationResult;
    expectedUid?: string;
    authEmail?: string;
    phoneLocal?: string;
    phoneE164?: string;
    error?: string;
  }>;
  onVerifyResetOtp: (payload: {
    confirmationResult: ConfirmationResult;
    otpCode: string;
    expectedUid: string;
    phoneE164: string;
  }) => Promise<{ ok: boolean; phoneProofToken?: string; error?: string }>;
  onCompleteResetPassword: (payload: {
    newPassword: string;
    confirmPassword: string;
    phoneProofToken: string;
    phoneE164: string;
    authEmail: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCancelResetOtp: () => Promise<void>;
  onClearResetRecaptcha?: (hostEl?: HTMLElement | null) => void;
  onGoSignUp: () => void;
}

export function LoginModal({
  siteName,
  logoUrl,
  isOpen,
  onClose,
  onLogin,
  onGoogleLogin,
  onForgotPassword,
  onSendResetOtp,
  onVerifyResetOtp,
  onCompleteResetPassword,
  onCancelResetOtp,
  onClearResetRecaptcha,
  onGoSignUp,
}: LoginModalProps) {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [forgotStage, setForgotStage] = useState<'input' | 'otp' | 'new-password'>('input');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetConfirmation, setResetConfirmation] = useState<ConfirmationResult | null>(null);
  const [resetExpectedUid, setResetExpectedUid] = useState('');
  const [resetAuthEmail, setResetAuthEmail] = useState('');
  const [resetPhoneLocal, setResetPhoneLocal] = useState('');
  const [resetPhoneE164, setResetPhoneE164] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetProofToken, setResetProofToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const recaptchaRef = useRef<HTMLDivElement | null>(null);
  const otpRequestInFlightRef = useRef(false);
  const clearResetRecaptchaRef = useRef(onClearResetRecaptcha);
  clearResetRecaptchaRef.current = onClearResetRecaptcha;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!isOpen) {
      clearResetRecaptchaRef.current?.(recaptchaRef.current);
    }
  }, [isOpen]);

  useEffect(() => {
    const hostEl = recaptchaRef.current;
    return () => {
      clearResetRecaptchaRef.current?.(hostEl);
    };
  }, []);

  if (!isOpen) return null;

  const resetForgotState = () => {
    setForgotStage('input');
    setResetConfirmation(null);
    setResetExpectedUid('');
    setResetAuthEmail('');
    setResetPhoneLocal('');
    setResetPhoneE164('');
    setResetOtp('');
    setResetProofToken('');
    setNewPassword('');
    setConfirmNewPassword('');
    setResendCooldown(0);
  };

  const handleClose = () => {
    if (mode === 'forgot' && forgotStage !== 'input') {
      void onCancelResetOtp();
    } else {
      clearResetRecaptchaRef.current?.(recaptchaRef.current);
    }
    setError('');
    setSuccessMsg('');
    setMode('login');
    resetForgotState();
    onClose();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!identifier.trim() || !password) {
      setError('Please enter your Mobile Number (+880) / Username and Password.');
      return;
    }
    setLoading(true);
    try {
      const res = await onLogin(identifier.trim(), password);
      if (!res.ok) {
        setError(res.error || 'Login failed. Please try again.');
      } else {
        setPassword('');
        handleClose();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (loading) return;
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await onGoogleLogin();
      if (!res.ok) {
        setError(res.error || 'Google sign-in failed. Please try again.');
      } else {
        handleClose();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendForgotOtpOrEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpRequestInFlightRef.current || loading) return;
    setError('');
    setSuccessMsg('');
    const target = resetIdentifier.trim();
    if (!target) {
      setError('Please enter your registered Bangladesh Mobile Number (+880) or Email.');
      return;
    }

    otpRequestInFlightRef.current = true;
    setLoading(true);
    try {
      if (target.includes('@')) {
        const res = await onForgotPassword(target);
        if (!res.ok) {
          setError(res.error || 'Unable to process password reset.');
        } else {
          setSuccessMsg(
            res.message || 'Password reset link sent. Please check your email inbox.'
          );
        }
        return;
      }

      if (!recaptchaRef.current) {
        setError('Security verification widget not ready. Please try again.');
        return;
      }
      const res = await onSendResetOtp(target, recaptchaRef.current);
      if (!res.ok || !res.confirmationResult || !res.phoneE164) {
        setError(res.error || 'Unable to send SMS OTP to this mobile number.');
        return;
      }

      setResetConfirmation(res.confirmationResult);
      setResetExpectedUid(res.expectedUid || '');
      setResetAuthEmail(res.authEmail || '');
      setResetPhoneLocal(res.phoneLocal || '');
      setResetPhoneE164(res.phoneE164);
      setResetOtp('');
      setForgotStage('otp');
      setResendCooldown(60);
      setSuccessMsg(`6-digit SMS OTP sent to ${res.phoneE164}.`);
    } finally {
      otpRequestInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleResendForgotOtp = async () => {
    if (resendCooldown > 0 || loading || otpRequestInFlightRef.current || !recaptchaRef.current) return;
    setError('');
    setSuccessMsg('');
    otpRequestInFlightRef.current = true;
    setLoading(true);
    try {
      const res = await onSendResetOtp(resetPhoneLocal || resetIdentifier.trim(), recaptchaRef.current);
      if (!res.ok || !res.confirmationResult || !res.phoneE164) {
        setError(res.error || 'Could not resend OTP.');
        return;
      }
      setResetConfirmation(res.confirmationResult);
      setResendCooldown(60);
      setSuccessMsg(`A new 6-digit OTP has been sent to ${res.phoneE164}.`);
    } finally {
      otpRequestInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleVerifyForgotOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!resetConfirmation) {
      setError('OTP session expired. Please request a new OTP.');
      setForgotStage('input');
      return;
    }
    const cleanOtp = resetOtp.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Please enter the 6-digit SMS OTP code.');
      return;
    }
    setLoading(true);
    try {
      const res = await onVerifyResetOtp({
        confirmationResult: resetConfirmation,
        otpCode: cleanOtp,
        expectedUid: resetExpectedUid,
        phoneE164: resetPhoneE164,
      });
      if (!res.ok || !res.phoneProofToken) {
        setError(res.error || 'Invalid OTP code.');
        return;
      }
      setResetProofToken(res.phoneProofToken);
      setForgotStage('new-password');
      setSuccessMsg('Phone verified! Set your new password below.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New Password and Confirm Password do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await onCompleteResetPassword({
        newPassword,
        confirmPassword: confirmNewPassword,
        phoneProofToken: resetProofToken,
        phoneE164: resetPhoneE164,
        authEmail: resetAuthEmail,
      });
      if (!res.ok) {
        setError(res.error || 'Could not reset password.');
        return;
      }
      const prefillPhone = resetPhoneLocal || resetIdentifier.trim();
      resetForgotState();
      setMode('login');
      setIdentifier(prefillPhone);
      setPassword('');
      setSuccessMsg('Password updated successfully! Login with your mobile number and new password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-[400px] bg-white text-slate-900 rounded-2xl overflow-hidden shadow-2xl">
        <div className="bg-[#0c8c84] px-5 py-4 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-white">
            {mode === 'login' ? `Welcome To ${siteName || 'AMK40'}` : 'Reset Password'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-white/15 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dedicated reCAPTCHA mount for Forgot Password Phone OTP */}
        <div ref={recaptchaRef} className="sr-only" aria-hidden="true" />

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="p-6 space-y-4">
            {successMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Username <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center border border-slate-300 rounded-full px-4 h-12 focus-within:border-[#0c8c84] transition-colors">
                <User className="w-4 h-4 text-[#0c8c84] mr-3 shrink-0" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter username or mobile"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Password <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center border border-slate-300 rounded-full px-4 h-12 focus-within:border-[#0c8c84] transition-colors">
                <Lock className="w-4 h-4 text-[#0c8c84] mr-3 shrink-0" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Password"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-slate-500 hover:text-slate-700 p-1 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex justify-end mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccessMsg('');
                    resetForgotState();
                    setResetIdentifier(identifier);
                    setMode('forgot');
                  }}
                  className="text-xs font-medium text-slate-700 hover:text-[#0c8c84] hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
            </div>

            {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-full bg-[#0c8c84] hover:bg-[#0a766f] disabled:opacity-75 text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>LOGIN</span>
              )}
            </button>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                or
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="w-full h-11 rounded-full border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-75 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
            >
              <GoogleMark />
              <span>Continue with Google (Optional)</span>
            </button>

            <p className="text-center text-xs text-slate-700 pt-1">
              Do not have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onGoSignUp();
                }}
                className="text-[#0c8c84] font-bold underline cursor-pointer"
              >
                Sign up
              </button>
            </p>
          </form>
        ) : forgotStage === 'input' ? (
          <form onSubmit={handleSendForgotOtpOrEmail} className="p-6 space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Enter your registered <strong>Bangladesh Mobile Number (+880)</strong> or Email to
                verify and reset your password. Direct username accounts without verified phone/email
                can contact Customer Support.
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Registered Mobile Number (+880) or Email
              </label>
              <div className="flex items-center border border-slate-300 rounded-full px-3.5 h-11 focus-within:border-[#0c8c84]">
                {resetIdentifier.includes('@') ? (
                  <Mail className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                ) : (
                  <Phone className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                )}
                <input
                  type="text"
                  required
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  placeholder="017XXXXXXXX or +88017XXXXXXXX"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}
            {successMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-[#0c8c84] hover:bg-[#0a766f] disabled:opacity-75 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending Verification...</span>
                </>
              ) : resetIdentifier.includes('@') ? (
                <span>Send Reset Link</span>
              ) : (
                <span>Send SMS OTP</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setSuccessMsg('');
                resetForgotState();
                setMode('login');
              }}
              className="w-full text-center text-xs font-bold text-[#0c8c84] hover:underline cursor-pointer"
            >
              ← Back to Login
            </button>
          </form>
        ) : forgotStage === 'otp' ? (
          <form onSubmit={handleVerifyForgotOtp} className="p-6 space-y-4">
            <div className="rounded-xl bg-teal-50 border border-teal-200 p-3 text-xs text-teal-900 flex items-start gap-2.5">
              <MessageSquare className="w-4 h-4 text-[#0c8c84] shrink-0 mt-0.5" />
              <span>
                Enter the 6-digit SMS OTP sent to{' '}
                <strong className="font-mono">{resetPhoneE164}</strong> to verify ownership.
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                6-Digit SMS OTP Code
              </label>
              <div className="flex items-center border border-slate-300 rounded-full px-3.5 h-11 focus-within:border-[#0c8c84]">
                <KeyRound className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={resetOtp}
                  onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full bg-transparent text-sm font-mono tracking-widest text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal focus:outline-none"
                />
              </div>
            </div>

            {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}
            {successMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-[#0c8c84] hover:bg-[#0a766f] disabled:opacity-75 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying OTP...</span>
                </>
              ) : (
                <span>Verify OTP</span>
              )}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setError('');
                  setSuccessMsg('');
                  setForgotStage('input');
                }}
                className="text-slate-600 font-semibold hover:underline cursor-pointer"
              >
                ← Change Number
              </button>
              <button
                type="button"
                disabled={loading || resendCooldown > 0}
                onClick={handleResendForgotOtp}
                className="text-[#0c8c84] font-bold hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer"
              >
                {resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : 'Resend OTP'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleUpdateNewPassword} className="p-6 space-y-4">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Phone <strong className="font-mono">{resetPhoneE164}</strong> verified! Set your new
                password below.
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                New Password <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center border border-slate-300 rounded-full px-3.5 h-11 focus-within:border-[#0c8c84]">
                <Lock className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Confirm New Password <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center border border-slate-300 rounded-full px-3.5 h-11 focus-within:border-[#0c8c84]">
                <Lock className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                <input
                  type={showConfirmNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmNewPassword(!showConfirmNewPassword)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  aria-label={showConfirmNewPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-[#0c8c84] hover:bg-[#0a766f] disabled:opacity-75 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </button>

            <button
              type="button"
              onClick={async () => {
                await onCancelResetOtp();
                setError('');
                setSuccessMsg('');
                resetForgotState();
                setMode('login');
              }}
              className="w-full text-center text-xs font-bold text-[#0c8c84] hover:underline cursor-pointer"
            >
              Cancel &amp; Back to Login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

interface SignUpViewProps {
  siteName: string;
  logoUrl?: string;
  promoTitle: string;
  initialReferCode?: string;
  onBack: () => void;
  onOpenLogin: () => void;
  onDirectRegister: (payload: {
    username: string;
    password: string;
    mobile?: string;
    countryCode?: string;
    referCode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onGoogleLogin: (extra?: {
    username?: string;
    mobile?: string;
    countryCode?: string;
    referCode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function SignUpView({
  siteName,
  logoUrl,
  initialReferCode = '',
  onBack,
  onOpenLogin,
  onDirectRegister,
  onGoogleLogin,
}: SignUpViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [countryCode, setCountryCode] = useState('+880');
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [mobile, setMobile] = useState('');
  const [referCode, setReferCode] = useState(initialReferCode);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  const selectedCountry =
    COUNTRY_OPTIONS.find((c) => c.code === countryCode) || COUNTRY_OPTIONS[0];

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || googleLoading) return;
    setError('');

    const cleanUser = username.trim();
    if (!/^[a-zA-Z0-9]{4,15}$/.test(cleanUser)) {
      setError('Username must be 4-15 char, allow numbers, no space.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    const digits = mobile.replace(/\D/g, '');
    if (digits.length > 0 && digits.length < 7) {
      setError('If providing a Mobile Number, please enter at least 7 digits (or leave it empty).');
      return;
    }

    setLoading(true);
    try {
      const res = await onDirectRegister({
        username: cleanUser,
        password,
        mobile: digits ? digits : undefined,
        countryCode,
        referCode: referCode.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'Could not create account. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    if (loading || googleLoading) return;
    setError('');
    setGoogleLoading(true);
    try {
      const res = await onGoogleLogin({
        username: username.trim() || undefined,
        mobile: mobile.trim() || undefined,
        countryCode,
        referCode: referCode.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'Google Sign-Up failed. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-white text-slate-900 pb-24">
      {/* Teal Top Header matching Screenshot 3 */}
      <div className="bg-[#0c8c84] px-4 h-14 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-white font-semibold text-base cursor-pointer min-h-[44px]"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>Sign Up</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onBack();
            onOpenLogin();
          }}
          className="text-xs font-bold text-white/95 hover:text-white underline cursor-pointer min-h-[44px] px-1"
        >
          Login
        </button>
      </div>

      {/* Promotional Casino Hero Banner matching Screenshot 3 */}
      <div className="relative w-full h-28 sm:h-36 overflow-hidden bg-[#06181a]">
        <img
          src={signupCasinoBanner}
          alt={`${siteName} Sign Up Promotion`}
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/35" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4">
          <BrandLogo size="md" siteName={siteName} logoUrl={logoUrl} />
          <span className="px-5 py-1 rounded-md border border-[#14d8b4]/75 bg-[#032625]/85 text-white text-xs font-extrabold tracking-widest uppercase shadow-[0_0_18px_rgba(20,216,180,0.35)]">
            SIGN UP
          </span>
        </div>
      </div>

      <form onSubmit={handleDirectSubmit} className="max-w-md mx-auto px-5 py-6 space-y-4">
        <div>
          <label className="block text-sm font-bold text-slate-800 mb-1.5">
            Username <span className="text-red-500">*</span>
          </label>
          <div className="flex items-center border border-slate-300 rounded-full px-4 h-12 focus-within:border-[#0c8c84] transition-colors">
            <User className="w-4 h-4 text-[#0c8c84] mr-3 shrink-0" />
            <input
              type="text"
              required
              autoComplete="username"
              maxLength={15}
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
              placeholder="4-15 char, allow numbers, no space"
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-bold text-slate-800 mb-1.5">
            Password <span className="text-red-500">*</span>
          </label>
          <div className="flex items-center border border-slate-300 rounded-full px-4 h-12 focus-within:border-[#0c8c84] transition-colors">
            <Lock className="w-4 h-4 text-[#0c8c84] mr-3 shrink-0" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter Password"
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="text-slate-500 hover:text-slate-700 p-1 cursor-pointer"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="relative">
          <label className="block text-sm font-bold text-slate-800 mb-1.5">
            Mobile Number{' '}
            <span className="text-xs font-normal text-slate-400">(Optional)</span>
          </label>
          <div className="flex items-center border border-slate-300 rounded-full h-12 overflow-hidden focus-within:border-[#0c8c84] transition-colors">
            <button
              type="button"
              onClick={() => setCountryMenuOpen((prev) => !prev)}
              className="h-full px-3.5 inline-flex items-center gap-1.5 border-r border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-700 shrink-0 cursor-pointer"
              aria-label="Select country calling code"
            >
              <CountryFlag iso={selectedCountry.iso} />
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>
            <span className="pl-3 pr-1.5 text-sm font-semibold text-slate-800 shrink-0 select-none">
              {countryCode}
            </span>
            <input
              type="tel"
              autoComplete="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/[^\d]/g, ''))}
              placeholder={countryCode === '+880' ? '17XXXXXXXX (Optional)' : 'Optional'}
              className="w-full pr-4 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          {countryMenuOpen && (
            <div className="absolute left-0 top-[76px] z-20 w-56 rounded-xl border border-slate-200 bg-white shadow-xl py-1 max-h-60 overflow-y-auto">
              {COUNTRY_OPTIONS.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    setCountryCode(item.code);
                    setCountryMenuOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-teal-50 cursor-pointer ${
                    item.code === countryCode ? 'bg-teal-50/70 font-bold text-[#0c8c84]' : 'text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <CountryFlag iso={item.iso} />
                    <span>{item.name}</span>
                  </span>
                  <span className="font-mono text-slate-500">{item.code}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-bold text-slate-800 mb-1.5">
            Refer Code <span className="text-xs font-normal text-slate-400">(Optional)</span>
          </label>
          <div className="flex items-center border border-slate-300 rounded-full px-4 h-12 focus-within:border-[#0c8c84] transition-colors">
            <Gift className="w-4 h-4 text-[#0c8c84] mr-3 shrink-0" />
            <input
              type="text"
              value={referCode}
              onChange={(e) => setReferCode(e.target.value)}
              placeholder="Optional"
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3">
            <p className="text-xs text-red-700 font-semibold leading-relaxed">{error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || googleLoading}
          className="w-full h-12 rounded-full bg-[#0c8c84] hover:bg-[#0a766f] disabled:opacity-75 text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2.5 cursor-pointer transition-colors shadow-sm"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Creating Account...</span>
            </>
          ) : (
            <span>CONFIRM</span>
          )}
        </button>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            or
          </span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <button
          type="button"
          disabled={loading || googleLoading}
          onClick={handleGoogleSignUp}
          className="w-full h-12 rounded-full border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-75 text-slate-800 font-bold text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors shadow-xs"
        >
          {googleLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#0c8c84]" />
              <span>Connecting Google Account...</span>
            </>
          ) : (
            <>
              <GoogleMark />
              <span>Continue with Google (Optional)</span>
            </>
          )}
        </button>

        <p className="text-center text-xs text-slate-700 leading-relaxed pt-1">
          By proceeding you agree to our{' '}
          <button
            type="button"
            onClick={() => setShowTerms(!showTerms)}
            className="text-[#0c8c84] font-semibold underline cursor-pointer"
          >
            Terms and Conditions
          </button>
        </p>

        {showTerms && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
            <p className="font-bold text-slate-800">Platform Terms &amp; Conditions</p>
            <p>
              Users must be 18+ years old. Accounts use a unique Username and securely hashed
              Password; adding a mobile number is optional.
            </p>
          </div>
        )}
      </form>
    </div>
  );
}

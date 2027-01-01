import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  changeMemberPassword,
  generateStrongMemberPassword,
  MemberSession,
  updateFirebaseUserProfile,
  updateMemberProfile,
} from '../services/authService';
import { isSoundMuted, playRichSound, setSoundMuted } from '../services/soundService';
import { ToastKind, UserWallet } from '../types/game';

type SettingsTab = 'profile' | 'security' | 'prefs' | 'policy';

const LANG_KEY = 'arkingwin_app_lang_v1';

interface SettingsPolicyModalProps {
  isOpen: boolean;
  initialTab?: 'profile' | 'policy';
  policyOnly?: boolean;
  uid?: string | null;
  memberSession?: MemberSession | null;
  wallet?: UserWallet | null;
  onMemberSessionUpdate?: (session: MemberSession) => void;
  onSignOut?: () => void;
  onClose: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

export function SettingsPolicyModal({
  isOpen,
  initialTab = 'profile',
  policyOnly = false,
  uid = null,
  memberSession = null,
  wallet = null,
  onMemberSessionUpdate,
  onSignOut,
  onClose,
  onToast,
}: SettingsPolicyModalProps) {
  const [tab, setTab] = useState<SettingsTab>(policyOnly ? 'policy' : initialTab);
  const [displayName, setDisplayName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [mobileInput, setMobileInput] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // Security tab (Password Change)
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  // Preferences tab
  const [soundMuted, setSoundMutedState] = useState<boolean>(() => isSoundMuted());
  const [lang, setLang] = useState<'hinglish' | 'english'>(() => {
    try {
      return localStorage.getItem(LANG_KEY) === 'english' ? 'english' : 'hinglish';
    } catch {
      return 'hinglish';
    }
  });

  const existingLinkedEmail = (memberSession?.email || wallet?.email || '').trim();
  const isMemberEmailLocked = Boolean(memberSession && memberSession.email.trim());

  useEffect(() => {
    if (!isOpen) return;
    setTab(policyOnly ? 'policy' : initialTab);
    setDisplayName(memberSession?.displayName || wallet?.displayName || '');
    setEmailInput(memberSession?.email || wallet?.email || '');
    setMobileInput(memberSession?.mobile || wallet?.mobile || '');
    setAddress(memberSession?.address ?? wallet?.address ?? '');
    setCity(memberSession?.city ?? wallet?.city ?? '');
    setPincode(memberSession?.pincode ?? wallet?.pincode ?? '');
    setOldPass('');
    setNewPass('');
    setSoundMutedState(isSoundMuted());
  }, [isOpen, initialTab, policyOnly, memberSession, wallet]);

  const handleCopyAccountId = async () => {
    const idText = memberSession?.userId10 || uid || '';
    if (!idText) return;
    try {
      await navigator.clipboard.writeText(idText);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1600);
      onToast('success', 'User ID Copied!');
    } catch {
      onToast('warning', 'Copy manually');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      onToast('warning', 'Name required', 'Enter at least 2 characters.');
      return;
    }
    const cleanEmail = emailInput.trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      onToast('warning', 'Invalid Email ID', 'Sahi email address dalein.');
      return;
    }
    const cleanMobileDigits = mobileInput.replace(/\D/g, '');
    if (mobileInput.trim() && cleanMobileDigits.length < 10) {
      onToast('warning', 'Invalid Mobile Number', '10-digit mobile number dalein.');
      return;
    }

    setSaving(true);
    try {
      if (memberSession && onMemberSessionUpdate) {
        const updated = await updateMemberProfile({
          token: memberSession.token,
          userId10: memberSession.userId10,
          email: isMemberEmailLocked ? memberSession.email : cleanEmail,
          mobile: cleanMobileDigits.slice(0, 12),
          displayName: cleanName,
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
        });
        onMemberSessionUpdate(updated);
      } else if (uid) {
        await updateFirebaseUserProfile(uid, {
          displayName: cleanName,
          mobile: cleanMobileDigits.slice(0, 12),
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
        });
      }
      onToast('success', 'Settings Saved!', 'Email, mobile & profile details update ho gaye.');
      onClose();
    } catch (err) {
      onToast(
        'error',
        'Could not save settings',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberSession || changingPass) return;
    if (oldPass.length !== 10 || newPass.length !== 10) {
      onToast('warning', '10-Char Password Required', 'Purana aur naya dono 10 characters ke hone chahiye.');
      return;
    }
    setChangingPass(true);
    try {
      await changeMemberPassword({
        userId10: memberSession.userId10,
        oldPassword: oldPass,
        newPassword: newPass,
      });
      await navigator.clipboard.writeText(newPass.toUpperCase()).catch(() => {});
      setOldPass('');
      setNewPass('');
      onToast(
        'success',
        'Password Changed & Copied!',
        'Naya password clipboard par copy ho gaya hai.'
      );
    } catch (err) {
      onToast(
        'error',
        'Password change failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setChangingPass(false);
    }
  };

  const handleToggleSound = () => {
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    setSoundMutedState(nextMuted);
    if (!nextMuted) {
      playRichSound('tap');
    }
    onToast('info', nextMuted ? 'Game Sounds Muted' : 'Game Sounds ON');
  };

  const handleSelectLang = (nextLang: 'hinglish' | 'english') => {
    setLang(nextLang);
    try {
      localStorage.setItem(LANG_KEY, nextLang);
    } catch {
      // Ignore storage error
    }
    onToast('success', `Language: ${nextLang === 'hinglish' ? 'Hinglish' : 'English'}`);
  };

  const handleClearCache = () => {
    try {
      localStorage.removeItem('arkingwin_live_aviator_history_v1');
    } catch {
      // Ignore
    }
    onToast('success', 'Game Cache Cleared', 'Wallet aur login safe hain.');
  };

  const tabs: { id: SettingsTab; label: string; Icon: typeof UserIcon }[] = [
    { id: 'profile', label: 'Account', Icon: UserIcon },
    { id: 'security', label: 'Security', Icon: Lock },
    { id: 'prefs', label: 'App', Icon: Sliders },
    { id: 'policy', label: 'Policy', Icon: FileText },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-900 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold truncate">
                    {policyOnly ? 'Terms & Privacy Policy' : 'App Settings & Account'}
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">
                    {memberSession
                      ? `User ID: ${memberSession.userId10}`
                      : 'ArkingWin Account, Security & Preferences'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            {!policyOnly && (
              <div className="grid grid-cols-4 gap-1 p-1.5 bg-slate-100 border-b border-slate-200 shrink-0">
                {tabs.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`min-h-[38px] px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      tab === id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              {tab === 'profile' && !policyOnly && (
                <form onSubmit={handleSaveProfile} className="space-y-3.5">
                  {/* Account ID + Copy */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="block text-[10px] text-slate-500 font-bold uppercase tracking-wide">
                        Account ID
                      </span>
                      <span className="font-mono font-extrabold text-slate-900 truncate block">
                        {memberSession?.userId10 || uid || 'Active User'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyAccountId()}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-slate-700 flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  {/* One-Click missing email warning */}
                  {memberSession && !existingLinkedEmail && (
                    <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 flex items-start gap-2.5">
                      <Mail className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <p className="text-[11px] text-amber-950 font-semibold leading-relaxed">
                        <strong>One-Click Account:</strong> Password bhulne par reset
                        karne ke liye neeche apna <strong>Email ID</strong> aur{' '}
                        <strong>Mobile Number</strong> zaroor add karein!
                      </p>
                    </div>
                  )}

                  {/* Full Name */}
                  <div>
                    <label
                      htmlFor="settings-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Full Name (Apna Naam) *
                    </label>
                    <input
                      id="settings-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
                    />
                  </div>

                  {/* Email ID (Linkable for One-Click accounts) */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="settings-email"
                        className="text-xs font-semibold text-slate-700 flex items-center gap-1"
                      >
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span>Email ID (Password Reset ke liye)</span>
                      </label>
                      {existingLinkedEmail && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          Linked
                        </span>
                      )}
                    </div>
                    <input
                      id="settings-email"
                      type="email"
                      maxLength={120}
                      disabled={isMemberEmailLocked || !memberSession}
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Enter your Email ID"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm disabled:opacity-70"
                    />
                  </div>

                  {/* Mobile Number */}
                  <div>
                    <label
                      htmlFor="settings-mobile"
                      className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1"
                    >
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>Mobile Number</span>
                    </label>
                    <input
                      id="settings-mobile"
                      type="tel"
                      inputMode="numeric"
                      maxLength={12}
                      value={mobileInput}
                      onChange={(e) =>
                        setMobileInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 12))
                      }
                      placeholder="10-digit mobile number"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-mono tabular-nums"
                    />
                  </div>

                  {/* Full Address */}
                  <div>
                    <label
                      htmlFor="settings-address"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Full Address (Pura Pata)
                    </label>
                    <textarea
                      id="settings-address"
                      rows={2}
                      maxLength={240}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House no., Street, Locality, Landmark"
                      className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="settings-city"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        City
                      </label>
                      <input
                        id="settings-city"
                        type="text"
                        maxLength={80}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City / District"
                        className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-pincode"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Pincode
                      </label>
                      <input
                        id="settings-pincode"
                        type="text"
                        inputMode="numeric"
                        maxLength={10}
                        value={pincode}
                        onChange={(e) =>
                          setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))
                        }
                        placeholder="6-digit PIN"
                        className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Account Settings'}</span>
                  </button>
                </form>
              )}

              {tab === 'security' && !policyOnly && (
                <div className="space-y-4">
                  {/* Auto-Login Persistence Status */}
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-emerald-950">
                        Stay Logged In (Refresh Safe)
                      </p>
                      <p className="text-[11px] text-emerald-800">
                        Page refresh karne par bhi aapka account log out nahi hoga.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-black shrink-0">
                      ON
                    </span>
                  </div>

                  {/* Email Recovery Status */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900">
                        Forgot Password Recovery Email
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {existingLinkedEmail || 'Abhi koi Email ID link nahi hai'}
                      </p>
                    </div>
                    {existingLinkedEmail ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black shrink-0">
                        Ready
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTab('profile')}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-[10px] font-black shrink-0 cursor-pointer"
                      >
                        Add Email
                      </button>
                    )}
                  </div>

                  {/* Change Password Form for Member ID users */}
                  {memberSession && (
                    <form
                      onSubmit={handleChangePassword}
                      className="rounded-2xl border border-slate-200 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                          <KeyRound className="w-4 h-4 text-emerald-600" />
                          <span>Change 10-Char Password</span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => setNewPass(generateStrongMemberPassword())}
                          className="text-[10px] font-bold text-indigo-700 underline cursor-pointer"
                        >
                          Auto Generate
                        </button>
                      </div>

                      <input
                        type="text"
                        maxLength={10}
                        autoCapitalize="characters"
                        value={oldPass}
                        onChange={(e) =>
                          setOldPass(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
                          )
                        }
                        placeholder="CURRENT PASSWORD (10 CHAR)"
                        className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs tracking-wider uppercase"
                      />
                      <input
                        type="text"
                        maxLength={10}
                        autoCapitalize="characters"
                        value={newPass}
                        onChange={(e) =>
                          setNewPass(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
                          )
                        }
                        placeholder="NEW PASSWORD (10 CHAR)"
                        className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs tracking-wider uppercase"
                      />

                      <button
                        type="submit"
                        disabled={changingPass || oldPass.length !== 10 || newPass.length !== 10}
                        className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
                      >
                        {changingPass ? 'Updating...' : 'Update Password'}
                      </button>
                    </form>
                  )}

                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="w-full min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out from This Device</span>
                    </button>
                  )}
                </div>
              )}

              {tab === 'prefs' && !policyOnly && (
                <div className="space-y-3">
                  {/* Sound toggle */}
                  <div className="rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                        {soundMuted ? (
                          <VolumeX className="w-4 h-4 text-slate-500" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-emerald-600" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900">
                          Game Sound Effects
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Aviator engine, countdown &amp; win audio
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleSound}
                      className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                        !soundMuted ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          !soundMuted ? 'translate-x-5.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Test sound */}
                  <button
                    type="button"
                    onClick={() => {
                      if (soundMuted) {
                        setSoundMuted(false);
                        setSoundMutedState(false);
                      }
                      playRichSound('win');
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-emerald-600" />
                    <span>Test Game Sound</span>
                  </button>

                  {/* Language preference */}
                  <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                    <p className="text-xs font-extrabold text-slate-900">
                      Preferred Language
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(['hinglish', 'english'] as const).map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => handleSelectLang(l)}
                          className={`min-h-[38px] rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            lang === l
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {l === 'hinglish' ? 'Hinglish' : 'English'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Clear local game cache */}
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 text-slate-500" />
                    <span>Clear Game History Cache</span>
                  </button>
                </div>
              )}

              {tab === 'policy' && (
                <div className="space-y-4 text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <p className="text-emerald-950 font-medium">
                      ArkingWin operates transparent game rounds with atomic wallet
                      accounting and verified payment gateways.
                    </p>
                  </div>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      1. Terms &amp; Conditions
                    </h3>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>
                        Users must be <strong>18 years or older</strong> to create
                        an account and participate.
                      </li>
                      <li>
                        Link your <strong>Email ID &amp; Mobile Number</strong> in
                        Account Settings so you can easily reset your password if
                        forgotten.
                      </li>
                      <li>
                        Every Parity round runs for 60 seconds; betting closes
                        automatically during the final 5 seconds before settlement.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      2. Wallet, Deposit &amp; Withdrawal Policy
                    </h3>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>
                        Minimum deposit is ₹100 and minimum withdrawal is ₹100.
                        Ensure your UPI ID and profile details are accurate.
                      </li>
                      <li>
                        Fraudulent UTR submissions or duplicate claims may lead to
                        rejection or account suspension.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      3. Privacy &amp; Security Policy
                    </h3>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>
                        Passwords are salted and cryptographically hashed before
                        storage; plaintext passwords are never saved.
                      </li>
                      <li>
                        Your profile name, email, mobile, and address are used
                        solely for account recovery, support, and payout
                        verification.
                      </li>
                    </ul>
                  </section>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../context/AuthContext';
import { Capacitor } from '@capacitor/core';
import { NativeBiometric, BiometryType } from 'capacitor-native-biometric';
import {
  Crown, Download, Bookmark, ShieldAlert, LogOut,
  ChevronRight, X, Loader2, Lock, Fingerprint, ShieldCheck, ExternalLink, ArrowRight, Edit3
} from 'lucide-react';

// A 4-box OTP-style PIN entry. Keeps the same "4-digit string" value/onChange
// contract as the original masked text input, just presented as separate boxes.
const PinInputBoxes = ({ value, onChange, autoFocus = false }) => {
  const digits = value.split('').concat(Array(4).fill('')).slice(0, 4);
  const refs = [useRef(), useRef(), useRef(), useRef()];

  const setDigit = (idx, char) => {
    const next = digits.slice();
    next[idx] = char;
    onChange(next.join('').slice(0, 4));
  };

  const handleChange = (idx, e) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) {
      setDigit(idx, '');
      return;
    }
    const char = raw[raw.length - 1];
    setDigit(idx, char);
    if (idx < 3) refs[idx + 1].current?.focus();
  };

  const handleKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      refs[idx - 1].current?.focus();
    }
  };

  return (
    <div className="flex items-center justify-center gap-2.5">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={refs[i]}
          type="password"
          inputMode="numeric"
          maxLength={1}
          autoFocus={autoFocus && i === 0}
          value={d}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          className="w-12 h-14 bg-neutral-950 border-2 border-neutral-800 focus:border-red-600 rounded-xl text-white text-center text-xl font-mono outline-none transition-colors"
        />
      ))}
    </div>
  );
};

const Profile = () => {
  const navigate = useNavigate();
  const auth = useAuth() || {};
  const { user, is18Plus, toggle18Plus, logout } = auth;

  const [downloadCount, setDownloadCount] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);

  // Setup PIN states
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [setupError, setSetupError] = useState('');

  // Verify PIN states
  const [verifyPinInput, setVerifyPinInput] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  const [hasSavedPin, setHasSavedPin] = useState(false);

  // Authorized Admin Emails
  const ADMIN_EMAILS = ["admin@flixo.com", "benolynd@gmail.com"];
  const isAdmin = user?.email && ADMIN_EMAILS.includes(user.email);

  const [adultUnlocked, setAdultUnlocked] = useState(!!is18Plus);

  useEffect(() => {
    if (typeof is18Plus === 'boolean') {
      setAdultUnlocked(is18Plus);
    }
  }, [is18Plus]);

  const persistAdultStatus = async (value, extraFields = {}) => {
    setAdultUnlocked(value);
    if (typeof toggle18Plus === 'function') toggle18Plus(value);

    if (user?.uid) {
      const userRef = doc(db, 'users', user.uid);
      await setDoc(userRef, { is18Plus: value, ...extraFields }, { merge: true });
    }
  };

  useEffect(() => {
    const fetchUserData = async () => {
      if (!user?.uid) return;
      try {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
          const data = userSnap.data();
          if (data?.is18Plus) {
            setAdultUnlocked(true);
            if (typeof toggle18Plus === 'function') toggle18Plus(true);
          }
          if (data?.adultPin) {
            setHasSavedPin(true);
          }
        }
      } catch (error) {
        console.error('Error fetching user profile data:', error);
      }
    };

    fetchUserData();
  }, [user, toggle18Plus]);

  const handleToggleAdult = async () => {
    if (adultUnlocked) {
      try {
        await persistAdultStatus(false);
      } catch (err) {
        console.error('Error updating adult status:', err);
      }
    } else {
      if (hasSavedPin) {
        setShowVerifyModal(true);
      } else {
        setShowSetupModal(true);
      }
    }
  };

  const handleSavePinSetup = async (e) => {
    e.preventDefault();
    if (pinInput.length !== 4 || !/^\d+$/.test(pinInput)) {
      setSetupError('PIN must be exactly 4 digits.');
      return;
    }
    if (pinInput !== confirmPinInput) {
      setSetupError('PINs do not match.');
      return;
    }

    setSetupError('');
    try {
      await persistAdultStatus(true, {
        adultPin: pinInput,
        adultUnlockedAt: new Date().toISOString()
      });

      setHasSavedPin(true);
      setShowSetupModal(false);
      setPinInput('');
      setConfirmPinInput('');
    } catch (error) {
      console.error('Error saving PIN:', error);
      alert('Failed to save security PIN. Please try again.');
    }
  };

  const handleVerifyPin = async (e) => {
    e.preventDefault();
    setIsVerifying(true);
    setVerifyError('');

    try {
      if (!user?.uid) {
        setVerifyError('User session not found.');
        setIsVerifying(false);
        return;
      }

      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        const data = userSnap.data();
        const storedPin = data.adultPin != null ? String(data.adultPin) : null;
        const enteredPin = String(verifyPinInput);

        if (!storedPin || storedPin === enteredPin) {
          await persistAdultStatus(true);
          setShowVerifyModal(false);
          setVerifyPinInput('');
        } else {
          setVerifyError('Incorrect 4-digit PIN.');
        }
      } else {
        await persistAdultStatus(true, { adultPin: verifyPinInput });
        setShowVerifyModal(false);
        setVerifyPinInput('');
      }
    } catch (error) {
      console.error('Error verifying PIN:', error);
      setVerifyError('Verification failed. Try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleBiometricAuth = async () => {
    setIsVerifying(true);
    setVerifyError('');
    setSetupError('');

    try {
      if (Capacitor.isNativePlatform()) {
        const result = await NativeBiometric.isAvailable();

        if (!result.isAvailable) {
          setVerifyError('Fingerprint hardware not available or no fingerprint enrolled.');
          return;
        }

        const isFingerprint = result.biometryType === BiometryType.TOUCH_ID
          || result.biometryType === BiometryType.FINGERPRINT;

        await NativeBiometric.verifyIdentity({
          reason: 'Verify your fingerprint to enable 18+ mode',
          title: 'Security Verification',
          subtitle: isFingerprint ? 'Scan your fingerprint' : 'Verify your identity',
          description: 'Flixo needs to confirm it is really you.',
        });
      } else {
        if (!window.PublicKeyCredential) {
          throw new Error('Biometric auth not supported in this browser.');
        }
        const publicKey = {
          challenge: Uint8Array.from('FlixoSecureSession', c => c.charCodeAt(0)),
          rp: { name: 'Flixo App' },
          user: {
            id: Uint8Array.from(user?.uid || 'guest', c => c.charCodeAt(0)),
            name: user?.email || 'user',
            displayName: user?.displayName || 'Flixo User'
          },
          pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
          timeout: 60000,
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }
        };
        await navigator.credentials.create({ publicKey });
      }

      await persistAdultStatus(true);
      setShowVerifyModal(false);
      setShowSetupModal(false);
      setVerifyPinInput('');
    } catch (error) {
      console.warn('Biometric verification failed or was cancelled:', error);
      setVerifyError('Fingerprint verification failed. Try again or use your PIN.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white px-4 py-6 pb-28 space-y-6">
      <style>{`
        @keyframes crownGlow { 0%, 100% { box-shadow: 0 0 0 rgba(245,158,11,0); } 50% { box-shadow: 0 0 14px rgba(245,158,11,0.55); } }
        .crown-glow { animation: crownGlow 2.4s ease-in-out infinite; }
      `}</style>

      {/* Profile Header */}
      <div className="relative overflow-hidden rounded-3xl border border-neutral-800/80">
        <div className="absolute inset-0 bg-gradient-to-br from-red-950/40 via-neutral-900 to-neutral-950" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(220,38,38,0.25),transparent_55%)]" />
        <div className="relative flex items-center gap-4 p-4 backdrop-blur-xl">
          <div className="relative shrink-0">
            <img
              src={user?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
              alt="User Avatar"
              className="w-16 h-16 rounded-full object-cover border-2 border-red-600 ring-2 ring-red-600/30"
            />
            <div className="crown-glow absolute -bottom-1 -right-1 bg-amber-500 text-black p-1 rounded-full border border-black shadow-md">
              <Crown className="w-3.5 h-3.5 fill-black" />
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="text-base font-black text-white truncate">
              {user?.displayName || user?.email?.split('@')[0] || 'User Profile'}
            </h1>
            <p className="text-xs text-neutral-400 truncate">{user?.email}</p>

            <div className="inline-flex items-center gap-1.5 bg-gradient-to-r from-amber-500/20 to-amber-600/10 px-2.5 py-0.5 rounded-full border border-amber-500/30 text-[10px] font-bold text-amber-400">
              <Crown className="w-3 h-3 fill-amber-400" />
              <span>{isAdmin ? 'Administrator' : adultUnlocked ? 'Adult Zone Unlocked' : 'Standard Member'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ADMIN PORTAL LINK CARD */}
      {isAdmin && (
        <div className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-neutral-400 px-1">
            Admin Management
          </h2>
          
          <div 
            onClick={() => navigate('/admin/edit')}
            className="flex items-center justify-between bg-neutral-900/60 border border-neutral-800 p-4 rounded-2xl cursor-pointer hover:border-red-600/50 transition-all mb-2"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-red-600/15 text-red-500 rounded-xl">
                <Edit3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">Edit Media Catalog</h3>
                <p className="text-[10px] text-neutral-400">Update titles, categories, ratings & video streams</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-neutral-500" />
          </div>

          <div
            onClick={() => navigate('/admin/upload')}
            className="flex items-center justify-between bg-neutral-900/60 border border-neutral-800/80 p-4 rounded-2xl hover:border-red-600/50 hover:bg-neutral-900 transition-all cursor-pointer group active:scale-[0.98]"
          >
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-600/15 rounded-xl border border-red-600/30 text-red-500 group-hover:bg-red-600/25 transition-colors">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-white group-hover:text-red-500 transition-colors">
                  Upload & Manager Hub
                </h3>
                <p className="text-[11px] text-neutral-400">Manage categories, videos, movies & pornstars</p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-neutral-500 group-hover:translate-x-1 group-hover:text-red-500 transition-all" />
          </div>
        </div>
      )}

      {/* Downloaded Library Card */}
      <div className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wider text-neutral-400 px-1">
          Downloaded Library
        </h2>
        <div
          onClick={() => navigate('/downloads')}
          className="flex items-center justify-between bg-neutral-900/60 border border-neutral-800/80 p-4 rounded-2xl hover:border-neutral-700 hover:bg-neutral-900 transition-all cursor-pointer group active:scale-[0.98]"
        >
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-600/15 rounded-xl border border-red-600/30 text-red-500">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white group-hover:text-red-500 transition-colors">
                Downloaded Movies
              </h3>
              <p className="text-[11px] text-neutral-400">{downloadCount} items in library</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-neutral-500 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>

      {/* Saved Library Card */}
      <div className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wider text-neutral-400 px-1">
          Saved Library
        </h2>
        <div
          onClick={() => navigate('/saved')}
          className="flex items-center justify-between bg-neutral-900/60 border border-neutral-800/80 p-4 rounded-2xl hover:border-neutral-700 hover:bg-neutral-900 transition-all cursor-pointer group active:scale-[0.98]"
        >
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-600/15 rounded-xl border border-red-600/30 text-red-500">
              <Bookmark className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white group-hover:text-red-500 transition-colors">
                Saved Movies
              </h3>
              <p className="text-[11px] text-neutral-400">{savedCount} items in library</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-neutral-500 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>

      {/* Content Settings & 18+ Toggle */}
      <div className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wider text-neutral-400 px-1">
          Content Settings
        </h2>
        <div className="flex items-center justify-between bg-neutral-900/60 border border-neutral-800/80 p-4 rounded-2xl">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-600/15 rounded-xl border border-red-600/30 text-red-500">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                18+ Adult Category
                <span className="text-[9px] bg-green-600/20 text-green-400 border border-green-600/30 px-1.5 py-0.5 rounded font-mono font-bold">
                  FREE
                </span>
              </h3>
              <p className="text-[11px] text-neutral-400">
                Secure toggle with 4-digit PIN or fingerprint
              </p>
            </div>
          </div>

          <button
            onClick={handleToggleAdult}
            className={`relative w-12 h-6 rounded-full transition-colors duration-300 p-0.5 cursor-pointer ${
              adultUnlocked ? 'bg-red-600' : 'bg-neutral-800'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-300 ${
                adultUnlocked ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Sign Out Button */}
      <button
        onClick={logout}
        className="w-full flex items-center justify-center gap-2 py-3.5 bg-neutral-900/80 border border-neutral-800 text-red-500 font-bold text-xs rounded-2xl hover:bg-neutral-800 hover:border-red-800/50 active:scale-95 transition-all cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>Sign Out from Flixo</span>
      </button>

      {/* MODAL 1: Create Secret PIN */}
      {showSetupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="bg-gradient-to-b from-neutral-900 via-neutral-950 to-black border border-neutral-800 rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl relative overflow-hidden">
            <button
              onClick={() => setShowSetupModal(false)}
              className="absolute top-4 right-4 text-neutral-400 hover:text-white p-1 cursor-pointer z-10"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-1.5 pt-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-600/15 border border-red-600/30 rounded-full text-red-500 text-[10px] font-black uppercase tracking-widest">
                <Lock className="w-3 h-3" />
                <span>Security Setup</span>
              </div>
              <h2 className="text-lg font-black text-white tracking-tight">Create 4-Digit PIN</h2>
              <p className="text-xs text-neutral-400">Protect your 18+ Adult Zone with a secret PIN</p>
            </div>

            <form onSubmit={handleSavePinSetup} className="space-y-4 bg-neutral-900/80 border border-neutral-800 rounded-2xl p-4">
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-neutral-300 block text-center">New 4-Digit PIN</label>
                  <PinInputBoxes
                    value={pinInput}
                    onChange={(v) => { setPinInput(v); setSetupError(''); }}
                    autoFocus
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-neutral-300 block text-center">Confirm 4-Digit PIN</label>
                  <PinInputBoxes
                    value={confirmPinInput}
                    onChange={(v) => { setConfirmPinInput(v); setSetupError(''); }}
                  />
                </div>

                {setupError && (
                  <p className="text-[10px] text-red-500 font-semibold text-center">{setupError}</p>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-gradient-to-r from-red-600 to-red-700 text-white font-bold text-xs rounded-xl shadow-lg hover:from-red-500 hover:to-red-600 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Save PIN & Unlock Free</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={handleBiometricAuth}
                className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
              >
                <Fingerprint className="w-4 h-4 text-red-500" />
                <span>Or use Mobile Fingerprint / Face ID</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Verify PIN */}
      {showVerifyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="bg-gradient-to-b from-neutral-900 via-neutral-950 to-black border border-neutral-800 rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl relative overflow-hidden">
            <button
              onClick={() => setShowVerifyModal(false)}
              className="absolute top-4 right-4 text-neutral-400 hover:text-white p-1 cursor-pointer z-10"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-1.5 pt-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-600/15 border border-red-600/30 rounded-full text-red-500 text-[10px] font-black uppercase tracking-widest">
                <ShieldCheck className="w-3 h-3" />
                <span>Security Verification</span>
              </div>
              <h2 className="text-lg font-black text-white tracking-tight">Enter Secret PIN</h2>
              <p className="text-xs text-neutral-400">Enter your 4-digit PIN to enable 18+ mode</p>
            </div>

            <form onSubmit={handleVerifyPin} className="space-y-4 bg-neutral-900/80 border border-neutral-800 rounded-2xl p-4">
              <div className="space-y-2">
                <PinInputBoxes
                  value={verifyPinInput}
                  onChange={(v) => { setVerifyPinInput(v); setVerifyError(''); }}
                  autoFocus
                />

                {verifyError && (
                  <p className="text-[10px] text-red-500 font-semibold text-center">{verifyError}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-3 bg-gradient-to-r from-red-600 to-red-700 text-white font-bold text-xs rounded-xl shadow-lg hover:from-red-500 hover:to-red-600 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isVerifying ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <>
                    <span>Verify & Turn ON</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={handleBiometricAuth}
                className="w-full py-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Fingerprint className="w-4 h-4 text-red-500" />
                <span>Verify with Mobile Fingerprint</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;
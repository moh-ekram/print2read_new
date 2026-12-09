/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  X, 
  Mail, 
  Lock, 
  User, 
  LogIn, 
  UserPlus, 
  AlertCircle,
  CheckCircle,
  ShieldAlert
} from "lucide-react";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInWithPopup,
  updateProfile
} from "firebase/auth";
import { firebaseAuth, googleProvider, isFirebaseConfigured } from "../lib/firebase";
import { getUserProfileFromFirestore, saveUserProfileToFirestore, isAdminEmail } from "../lib/firestoreService";
import { UserProfile } from "../types";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (profile: UserProfile) => void;
}

export default function AuthModal({ isOpen, onClose, onSuccess }: AuthModalProps) {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const mapFirebaseAuthError = (err: any): string => {
    const code = err?.code || "";
    if (code === "auth/popup-closed-by-user") {
      return "গুগল লগইন পপআপটি বন্ধ করা হয়েছে। পুনরায় চেষ্টা করুন।";
    }
    if (code === "auth/popup-blocked") {
      return "আপনার ব্রাউজার পপআপ ব্লক করেছে। অনুগ্রহ করে পপআপ অনুমতি দিন।";
    }
    if (code === "auth/unauthorized-domain") {
      return "এই ডোমেইনটি Firebase Console → Authentication → Settings → Authorized domains-এ যুক্ত করুন।";
    }
    if (code === "auth/operation-not-allowed") {
      return "Firebase Console → Authentication → Sign-in method থেকে Google / Email লগইন চালু (Enable) করুন।";
    }
    if (code === "auth/account-exists-with-different-credential") {
      return "এই ইমেইল দিয়ে ইতিপূর্বে ভিন্ন পদ্ধতিতে অ্যাকাউন্ট খোলা হয়েছে।";
    }
    if (
      code === "auth/user-not-found" ||
      code === "auth/wrong-password" ||
      code === "auth/invalid-credential"
    ) {
      return "ভুল ইমেইল অথবা পাসওয়ার্ড প্রদান করেছেন।";
    }
    if (code === "auth/email-already-in-use") {
      return "এই ইমেইলটি ইতিমধ্যে নিবন্ধিত আছে। লগইন ট্যাব থেকে প্রবেশ করুন।";
    }
    if (code === "auth/weak-password") {
      return "পাসওয়ার্ডটি অত্যন্ত দুর্বল (কমপক্ষে ৬ অক্ষর দিন)।";
    }
    if (code === "auth/invalid-email") {
      return "দয়া করে একটি সঠিক ইমেইল ঠিকানা প্রদান করুন।";
    }
    if (code === "auth/network-request-failed") {
      return "ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ যাচাই করে আবার চেষ্টা করুন।";
    }
    return err?.message || "লগইন করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।";
  };

  // Quick sandbox login presets (shown only when Firebase is unavailable)
  const handleQuickLogin = async (role: "reader" | "writer" | "admin") => {
    setLoading(true);
    setError(null);
    try {
      let uid = "reader-1";
      if (role === "writer") uid = "writer-1";
      if (role === "admin") uid = "admin-1";

      const response = await fetch(`/api/users/${uid}`);
      if (response.ok) {
        const profile = await response.json();
        setSuccessMsg("সফলভাবে ডেমো অ্যাকাউন্টে প্রবেশ করা হয়েছে!");
        setTimeout(() => {
          onSuccess(profile);
          onClose();
        }, 700);
      } else {
        throw new Error("ডেমো অ্যাকাউন্ট লোড করা যায়নি।");
      }
    } catch (err: any) {
      setError(err.message || "লগইন করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!isFirebaseConfigured || !firebaseAuth) {
      setError("গুগল লগইন করতে ফায়ারবেস কনফিগারেশন সক্রিয় থাকতে হবে।");
      return;
    }

    setGoogleLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const result = await signInWithPopup(firebaseAuth, googleProvider);
      const userEmail = result.user.email || "";
      const initialRole = isAdminEmail(userEmail) ? "admin" : "reader";

      const profile = await getUserProfileFromFirestore(result.user.uid, {
        displayName: result.user.displayName || (userEmail ? userEmail.split("@")[0] : "গুগল ইউজার"),
        role: initialRole,
        email: userEmail,
        bio: isAdminEmail(userEmail)
          ? "Read-to-Print সিস্টেম অ্যাডমিন।"
          : "গুগল অ্যাকাউন্টের মাধ্যমে লগইনকৃত পাঠক।"
      });

      if (profile) {
        setSuccessMsg(
          isAdminEmail(userEmail)
            ? "স্বাগতম অ্যাডমিন! অ্যাডমিন প্যানেল সক্রিয় করা হয়েছে।"
            : "গুগল অ্যাকাউন্টের মাধ্যমে সফলভাবে লগইন করা হয়েছে!"
        );
        setTimeout(() => {
          onSuccess(profile as UserProfile);
          onClose();
        }, 700);
      } else {
        throw new Error("প্রোফাইল লোড করতে ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      console.error("Google Sign-In error:", err);
      setError(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!email || !password) {
      setError("দয়া করে ইমেইল এবং পাসওয়ার্ড প্রদান করুন।");
      return;
    }

    if (activeTab === "register" && !displayName.trim()) {
      setError("দয়া করে আপনার সম্পূর্ণ নাম প্রদান করুন।");
      return;
    }

    setLoading(true);

    try {
      if (isFirebaseConfigured && firebaseAuth) {
        if (activeTab === "login") {
          const userCredential = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
          const actualEmail = userCredential.user.email || email.trim();
          const profile = await getUserProfileFromFirestore(userCredential.user.uid, {
            email: actualEmail,
            displayName: userCredential.user.displayName || actualEmail.split("@")[0],
            role: isAdminEmail(actualEmail) ? "admin" : "reader"
          });
          if (profile) {
            setSuccessMsg(
              isAdminEmail(actualEmail)
                ? "স্বাগতম অ্যাডমিন! অ্যাডমিন অ্যাক্সেস সক্রিয় করা হয়েছে।"
                : "সফলভাবে লগইন করা হয়েছে!"
            );
            setTimeout(() => {
              onSuccess(profile as UserProfile);
              onClose();
            }, 700);
          } else {
            throw new Error("ইউজার প্রোফাইল ডাটাবেজে খুঁজে পাওয়া যায়নি।");
          }
        } else {
          const userCredential = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password);
          const actualEmail = userCredential.user.email || email.trim();
          const trimmedName = displayName.trim();
          await updateProfile(userCredential.user, { displayName: trimmedName }).catch(() => {});

          const profile = await saveUserProfileToFirestore(userCredential.user.uid, {
            displayName: trimmedName,
            role: isAdminEmail(actualEmail) ? "admin" : "reader",
            email: actualEmail,
            bio: bio.trim() || "বই পড়তে ও সংগ্রহ করতে ভালোবাসি।"
          });
          if (profile) {
            setSuccessMsg("নিবন্ধন সফল হয়েছে! রিড-টু-প্রিন্টে স্বাগতম।");
            setTimeout(() => {
              onSuccess(profile as UserProfile);
              onClose();
            }, 700);
          } else {
            throw new Error("প্রোফাইল তৈরি করা সম্ভব হয়নি।");
          }
        }
      } else {
        // Sandbox fallback
        const simulatedUid = email.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
        if (activeTab === "login") {
          const response = await fetch(`/api/users/${simulatedUid}`);
          if (response.ok) {
            const profile = await response.json();
            setSuccessMsg("স্যান্ডবক্স মোডে সফলভাবে লগইন করা হয়েছে!");
            setTimeout(() => {
              onSuccess(profile);
              onClose();
            }, 700);
          } else {
            throw new Error("লগইন করতে ব্যর্থ হয়েছে।");
          }
        } else {
          const response = await fetch(`/api/users/${simulatedUid}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              displayName: displayName.trim(),
              role: isAdminEmail(email) ? "admin" : "reader",
              bio: bio.trim() || "বই পড়তে ও সংগ্রহ করতে ভালোবাসি।"
            })
          });
          if (response.ok) {
            const profile = await response.json();
            setSuccessMsg("স্যান্ডবক্স মোডে নিবন্ধন সফল হয়েছে!");
            setTimeout(() => {
              onSuccess(profile);
              onClose();
            }, 700);
          } else {
            const errData = await response.json();
            throw new Error(errData.error || "নিবন্ধন করতে ব্যর্থ হয়েছে।");
          }
        }
      }
    } catch (err: any) {
      console.error("Auth error:", err);
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs transition-all">
      <div 
        id="auth-modal"
        className="relative w-full max-w-md bg-white border border-slate-100 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto"
      >
        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-2 bg-slate-50 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-full transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 md:p-8">
          {/* Header Title */}
          <div className="text-center mb-5">
            <h2 className="text-2xl font-black font-sans text-slate-800 tracking-tight flex items-center justify-center gap-2">
              <span className="p-1.5 bg-violet-100 text-violet-700 rounded-xl">Read</span>
              <span>to Print</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">পড়ুন, জমিয়ে রাখুন এবং ফিজিক্যাল প্রিন্ট নিন সহজেই</p>
          </div>

          {/* Primary Google Sign-in */}
          <button
            id="google-signin-btn"
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading || googleLoading}
            className="w-full py-3 px-4 bg-white border-2 border-slate-200 hover:border-indigo-300 hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2.5 shadow-2xs disabled:opacity-60 mb-5"
          >
            {googleLoading ? (
              <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24z"/>
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/>
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/>
              </svg>
            )}
            <span>{googleLoading ? "গুগল দিয়ে যাচাই হচ্ছে..." : "Google দিয়ে লগইন / সাইন-ইন করুন"}</span>
          </button>

          {/* Divider */}
          <div className="relative mb-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100"></div>
            </div>
            <div className="relative flex justify-center text-[10px] uppercase">
              <span className="bg-white px-2.5 text-slate-400 font-bold">অথবা ইমেইল ও পাসওয়ার্ড দিয়ে</span>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="flex border-b border-slate-100 mb-5 bg-slate-50 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => { setActiveTab("login"); setError(null); }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === "login"
                  ? "bg-white text-violet-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              লগইন
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab("register"); setError(null); }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === "register"
                  ? "bg-white text-violet-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              রেজিস্ট্রেশন
            </button>
          </div>

          {/* Messages */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-2 text-[11px] text-red-600 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-start gap-2 text-[11px] text-emerald-600 font-medium">
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Main Auth Form */}
          <form onSubmit={handleFormSubmit} className="space-y-4">
            {activeTab === "register" && (
              <>
                {/* Full Name */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1.5">সম্পূর্ণ নাম</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                      <User className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      placeholder="যেমন: সায়মন ইসলাম"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-150 rounded-2xl text-xs text-slate-700 placeholder-slate-400 focus:bg-white focus:border-violet-500 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Bio (Optional) */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1.5">সংক্ষিপ্ত বায়ো (ঐচ্ছিক)</label>
                  <textarea
                    placeholder="নিজের সম্পর্কে সংক্ষেপে কিছু বলুন..."
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={2}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-150 rounded-2xl text-xs text-slate-700 placeholder-slate-400 focus:bg-white focus:border-violet-500 focus:outline-none transition-all resize-none"
                  />
                </div>

                <p className="text-[10px] text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                  রেজিস্ট্রেশন করলে আপনি নরমাল ইউজার (পাঠক) হিসেবে যুক্ত হবেন। পরবর্তীতে প্রোফাইল থেকে লেখক হওয়ার আবেদন করতে পারবেন।
                </p>
              </>
            )}

            {/* Email Address */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1.5">ইমেইল ঠিকানা</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-150 rounded-2xl text-xs text-slate-700 placeholder-slate-400 focus:bg-white focus:border-violet-500 focus:outline-none transition-all"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1.5">পাসওয়ার্ড</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-150 rounded-2xl text-xs text-slate-700 placeholder-slate-400 focus:bg-white focus:border-violet-500 focus:outline-none transition-all"
                />
              </div>
            </div>

            {/* Form Submit Button */}
            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full py-3 px-4 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white rounded-2xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : activeTab === "login" ? (
                <>
                  <LogIn className="w-4 h-4" />
                  প্রবেশ করুন
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  নতুন অ্যাকাউন্ট তৈরি করুন
                </>
              )}
            </button>
          </form>

          {/* Sandboxed Presets (Shown only when Firebase is NOT active) */}
          {!isFirebaseConfigured && (
            <div className="mt-6 bg-amber-50/50 border border-amber-100 p-4 rounded-2xl">
              <p className="text-[10px] font-bold text-amber-800 flex items-center gap-1.5 mb-2.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                স্যান্ডবক্স ডেমো মোড (এক-ক্লিকে লগইন)
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickLogin("reader")}
                  className="py-1.5 px-1 bg-white hover:bg-slate-50 border border-slate-150 rounded-xl text-[9px] font-bold text-slate-700 transition-all cursor-pointer text-center"
                >
                  📖 পাঠক (Demo)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin("writer")}
                  className="py-1.5 px-1 bg-white hover:bg-slate-50 border border-slate-150 rounded-xl text-[9px] font-bold text-slate-700 transition-all cursor-pointer text-center"
                >
                  ✍️ লেখক (Demo)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin("admin")}
                  className="py-1.5 px-1 bg-white hover:bg-slate-50 border border-slate-150 rounded-xl text-[9px] font-bold text-slate-700 transition-all cursor-pointer text-center"
                >
                  🛡️ অ্যাডমিন (Demo)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

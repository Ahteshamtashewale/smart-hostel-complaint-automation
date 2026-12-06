import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Building2, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase.ts';
import { ResilientImage } from './StatusMeta.tsx';

const HERO_IMAGE = '/src/assets/images/hostel_campus_hero_1796582815779.jpg';

export function AuthGate() {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      setError(msg.includes('popup-closed-by-user') ? 'Sign-in window was closed before completion.' : msg);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Institutional Showcase Panel */}
      <div className="lg:col-span-7 relative min-h-[320px] lg:min-h-screen bg-slate-900 overflow-hidden flex flex-col justify-between">
        <ResilientImage
          src={HERO_IMAGE}
          alt="University student residence halls courtyard"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-slate-950/25"
          aria-hidden="true"
        />

        <div className="relative z-10 p-8 lg:p-12">
          <div className="inline-flex items-center gap-2.5 text-white">
            <Building2 className="w-5 h-5 text-blue-300" />
            <span className="text-base font-semibold tracking-tight">Hostel Operations Desk</span>
          </div>
        </div>

        <div className="relative z-10 p-8 lg:p-12 max-w-2xl">
          <h1 className="text-3xl lg:text-4xl font-bold text-white tracking-tight leading-tight mb-4">
            Smart Hostel Complaint Automation System
          </h1>
          <p className="text-slate-200 text-base leading-relaxed mb-8">
            Centralized digital maintenance portal connecting students, campus engineering staff, and hostel wardens through AI triage, automatic SLA enforcement, and n8n workflow orchestration.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-white/15 pt-6 text-slate-100">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold mb-1">
                <CheckCircle2 className="w-4 h-4 text-blue-300 shrink-0" />
                <span>AI Triage</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Automatic category detection, priority scoring, and department routing.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold mb-1">
                <Clock className="w-4 h-4 text-blue-300 shrink-0" />
                <span>SLA Tracking</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                2h Critical to 48h Low deadlines with automatic overdue escalations.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold mb-1">
                <ShieldCheck className="w-4 h-4 text-blue-300 shrink-0" />
                <span>Verified Closure</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Student confirmation, resolution proof, ratings, and reopen workflow.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:col-span-5 bg-white flex items-center justify-center p-8 lg:p-14 border-l border-slate-200">
        <div className="w-full max-w-sm">
          <p className="text-xs font-medium text-blue-700 mb-2">University Residential Services</p>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight mb-2">
            Sign in to your portal
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-8">
            Use your institutional Google account to submit complaints, manage assigned maintenance tickets, or oversee hostel analytics.
          </p>

          {error && (
            <div className="mb-6 p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.72 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.5s4.01 9.3 8.97 9.3c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.26-.16-1.93z"
              />
            </svg>
            <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 space-y-3 text-xs text-slate-500">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Student Portal</span>
              <span>Submit, track, confirm &amp; rate</span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Staff Portal</span>
              <span>SLA queue, proof upload &amp; fix</span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Warden / Admin</span>
              <span>Analytics, AI insights &amp; reports</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { HostelBlock, UserProfile } from '../types/hostel.ts';
import { updateMyProfile } from '../lib/firestoreService.ts';

interface Props {
  profile: UserProfile;
  blocks: HostelBlock[];
  onUpdated: () => Promise<void>;
}

export function ProfileView({ profile, blocks, onUpdated }: Props) {
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [studentId, setStudentId] = useState(profile.studentId || '');
  const [hostelBlock, setHostelBlock] = useState(profile.hostelBlock || blocks[0]?.name || '');
  const [roomNumber, setRoomNumber] = useState(profile.roomNumber || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await updateMyProfile(profile.uid, {
        displayName,
        studentId,
        hostelBlock,
        roomNumber,
        phone,
      });
      setSaved(true);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-5"
    >
      <div className="border-b border-slate-200 pb-4">
        <h2 className="text-lg font-bold text-slate-900">Resident &amp; Account Profile</h2>
        <p className="text-xs text-slate-500 mt-1">
          Account role: <strong className="font-mono text-slate-800">{profile.role}</strong> · Signed in as{' '}
          <span className="font-mono text-slate-700">{profile.email}</span>
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
      )}
      {saved && (
        <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          Profile updated successfully.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="profName" className="block text-xs font-medium text-slate-700 mb-1.5">
            Full Name
          </label>
          <input
            id="profName"
            type="text"
            required
            maxLength={120}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="profStuId" className="block text-xs font-medium text-slate-700 mb-1.5">
            Student / Staff ID
          </label>
          <input
            id="profStuId"
            type="text"
            maxLength={40}
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="profBlock" className="block text-xs font-medium text-slate-700 mb-1.5">
            Hostel Block
          </label>
          <select
            id="profBlock"
            value={hostelBlock}
            onChange={(e) => setHostelBlock(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
          >
            {blocks.map((b) => (
              <option key={b.id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="profRoom" className="block text-xs font-medium text-slate-700 mb-1.5">
            Room Number
          </label>
          <input
            id="profRoom"
            type="text"
            maxLength={30}
            value={roomNumber}
            onChange={(e) => setRoomNumber(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
          />
        </div>
      </div>

      <div>
        <label htmlFor="profPhone" className="block text-xs font-medium text-slate-700 mb-1.5">
          Contact Phone (Private — visible only to you and Hostel Admin)
        </label>
        <input
          id="profPhone"
          type="tel"
          maxLength={30}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+91 98XXXXXXXX"
          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
        />
      </div>

      <div className="pt-2 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-md cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </div>
    </form>
  );
}

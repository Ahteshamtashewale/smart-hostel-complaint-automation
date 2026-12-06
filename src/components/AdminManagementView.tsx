import React, { useState } from 'react';
import { Database, Plus } from 'lucide-react';
import {
  ComplaintCategory,
  HostelBlock,
  StaffDirectoryEntry,
  UserProfile,
  UserRole,
} from '../types/hostel.ts';
import {
  createCategoryAdmin,
  createHostelBlockAdmin,
  createStaffDirectoryAdmin,
  updateUserRoleByAdmin,
} from '../lib/firestoreService.ts';

interface Props {
  categories: ComplaintCategory[];
  blocks: HostelBlock[];
  staffRoster: StaffDirectoryEntry[];
  users: UserProfile[];
  seeded: boolean;
  seeding: boolean;
  onSeedDemo: () => Promise<void>;
  onRefreshAll: () => Promise<void>;
}

export function AdminManagementView({
  categories,
  blocks,
  staffRoster,
  users,
  seeded,
  seeding,
  onSeedDemo,
  onRefreshAll,
}: Props) {
  const [tab, setTab] = useState<'CATEGORIES' | 'BLOCKS' | 'STAFF' | 'USERS'>('CATEGORIES');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Category form
  const [catName, setCatName] = useState('');
  const [catDept, setCatDept] = useState('');
  const [catSla, setCatSla] = useState('24');
  const [catDesc, setCatDesc] = useState('');

  // Block form
  const [blockName, setBlockName] = useState('');
  const [blockCode, setBlockCode] = useState('');
  const [blockWarden, setBlockWarden] = useState('');
  const [blockFloors, setBlockFloors] = useState('4');
  const [blockRooms, setBlockRooms] = useState('120');

  // Staff form
  const [staffName, setStaffName] = useState('');
  const [staffDept, setStaffDept] = useState('Electrical Maintenance');
  const [staffSpecialty, setStaffSpecialty] = useState('Electrical');

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await createCategoryAdmin({
        name: catName,
        department: catDept,
        defaultSlaHours: Number(catSla) || 24,
        description: catDesc,
      });
      setCatName('');
      setCatDept('');
      setCatDesc('');
      setNotice('Category added to campus configuration.');
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add category.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await createHostelBlockAdmin({
        name: blockName,
        code: blockCode,
        wardenName: blockWarden,
        totalFloors: Number(blockFloors) || 4,
        totalRooms: Number(blockRooms) || 100,
      });
      setBlockName('');
      setBlockCode('');
      setBlockWarden('');
      setNotice('Hostel block added successfully.');
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add hostel block.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await createStaffDirectoryAdmin({
        name: staffName,
        department: staffDept,
        specialty: staffSpecialty,
      });
      setStaffName('');
      setNotice('Maintenance staff member added to auto-assignment roster.');
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add staff member.');
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (uid: string, nextRole: UserRole) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await updateUserRoleByAdmin(uid, nextRole);
      setNotice(`Updated user role to ${nextRole}.`);
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user role.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Hostel Administration &amp; Master Data</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure complaint categories, hostel residential blocks, maintenance staff roster, and user roles.
          </p>
        </div>

        {!seeded && (
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" />
            {seeding ? 'Seeding...' : 'Seed Default Campus Data'}
          </button>
        )}
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
        {(
          [
            ['CATEGORIES', `Categories (${categories.length})`],
            ['BLOCKS', `Hostel Blocks (${blocks.length})`],
            ['STAFF', `Maintenance Staff (${staffRoster.length})`],
            ['USERS', `Users & Roles (${users.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setError(null);
              setNotice(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
              tab === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
      )}
      {notice && (
        <div className="p-3.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>
      )}

      {tab === 'CATEGORIES' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Department</th>
                  <th className="py-3 px-4 text-right font-semibold">Default SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{c.name}</div>
                      {c.description && <div className="text-slate-500 mt-0.5">{c.description}</div>}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{c.department}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">{c.defaultSlaHours}h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleAddCategory} className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
            <h3 className="text-sm font-bold text-slate-900">Add Complaint Category</h3>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category name (e.g. Elevator / Lift)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <input
              type="text"
              required
              value={catDept}
              onChange={(e) => setCatDept(e.target.value)}
              placeholder="Responsible department"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <input
              type="number"
              min={1}
              max={168}
              value={catSla}
              onChange={(e) => setCatSla(e.target.value)}
              placeholder="Default SLA hours"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
            />
            <input
              type="text"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short scope description"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Category
            </button>
          </form>
        </div>
      )}

      {tab === 'BLOCKS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-4 font-semibold">Block</th>
                  <th className="py-3 px-4 font-semibold">Warden</th>
                  <th className="py-3 px-4 text-right font-semibold">Floors</th>
                  <th className="py-3 px-4 text-right font-semibold">Rooms</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {blocks.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {b.name} <span className="font-mono text-slate-400">({b.code})</span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{b.wardenName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{b.totalFloors}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{b.totalRooms}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleAddBlock} className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
            <h3 className="text-sm font-bold text-slate-900">Add Hostel Block</h3>
            <input
              type="text"
              required
              value={blockName}
              onChange={(e) => setBlockName(e.target.value)}
              placeholder="Block name (e.g. E Block Research)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <input
              type="text"
              required
              value={blockCode}
              onChange={(e) => setBlockCode(e.target.value)}
              placeholder="Code (e.g. E)"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
            />
            <input
              type="text"
              required
              value={blockWarden}
              onChange={(e) => setBlockWarden(e.target.value)}
              placeholder="Assigned Warden name"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={blockFloors}
                onChange={(e) => setBlockFloors(e.target.value)}
                placeholder="Floors"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
              <input
                type="number"
                min={1}
                value={blockRooms}
                onChange={(e) => setBlockRooms(e.target.value)}
                placeholder="Rooms"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Hostel Block
            </button>
          </form>
        </div>
      )}

      {tab === 'STAFF' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-4 font-semibold">Technician / Officer</th>
                  <th className="py-3 px-4 font-semibold">Department</th>
                  <th className="py-3 px-4 font-semibold">Auto-Route Specialty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffRoster.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{s.name}</td>
                    <td className="py-3 px-4 text-slate-700">{s.department}</td>
                    <td className="py-3 px-4 text-blue-800 font-medium">{s.specialty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleAddStaff} className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
            <h3 className="text-sm font-bold text-slate-900">Add Maintenance Staff</h3>
            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Full name"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <input
              type="text"
              required
              value={staffDept}
              onChange={(e) => setStaffDept(e.target.value)}
              placeholder="Department"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <select
              value={staffSpecialty}
              onChange={(e) => setStaffSpecialty(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Staff Member
            </button>
          </form>
        </div>
      )}

      {tab === 'USERS' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-4 font-semibold">Email</th>
                  <th className="py-3 px-4 font-semibold">Hostel / Room</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{u.displayName}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{u.email}</td>
                    <td className="py-3 px-4 text-slate-600">
                      {u.hostelBlock ? `${u.hostelBlock.split('(')[0].trim()} · ${u.roomNumber || '-'}` : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        disabled={busy}
                        onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                        className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        <option value="STUDENT">STUDENT</option>
                        <option value="STAFF">STAFF</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

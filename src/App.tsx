import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  User as UserIcon,
  Workflow,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase.ts';
import {
  ensureUserProfile,
  fetchAllUsersAdmin,
  fetchAutomationLogs,
  fetchComplaintsForRole,
  fetchNotifications,
  fetchReferenceData,
  markNotificationRead,
  seedCampusDemoDataset,
} from './lib/firestoreService.ts';
import {
  AppNotification,
  AutomationLog,
  Complaint,
  ComplaintCategory,
  HostelBlock,
  StaffDirectoryEntry,
  UserProfile,
  UserRole,
} from './types/hostel.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { SubmitComplaintView } from './components/SubmitComplaintView.tsx';
import { ComplaintsListView } from './components/ComplaintsListView.tsx';
import { ComplaintDetailView } from './components/ComplaintDetailView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { AutomationView } from './components/AutomationView.tsx';
import { AdminManagementView } from './components/AdminManagementView.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { ProfileView } from './components/ProfileView.tsx';

type NavKey =
  | 'OVERVIEW'
  | 'SUBMIT'
  | 'COMPLAINTS'
  | 'ANALYTICS'
  | 'AUTOMATION'
  | 'ADMIN'
  | 'NOTIFICATIONS'
  | 'PROFILE';

function HostelPortalApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Admins can preview Student or Staff portals to test end-to-end workflows
  const [roleViewOverride, setRoleViewOverride] = useState<UserRole | null>(null);

  const [nav, setNav] = useState<NavKey>('OVERVIEW');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [quickFilter, setQuickFilter] = useState<'ALL' | 'OPEN' | 'OVERDUE' | 'CRITICAL' | 'RESOLVED'>('ALL');

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [categories, setCategories] = useState<ComplaintCategory[]>([]);
  const [blocks, setBlocks] = useState<HostelBlock[]>([]);
  const [staffRoster, setStaffRoster] = useState<StaffDirectoryEntry[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [automationLogs, setAutomationLogs] = useState<AutomationLog[]>([]);
  const [seeded, setSeeded] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const effectiveRole: UserRole =
    profile?.role === 'ADMIN' && roleViewOverride ? roleViewOverride : profile?.role || 'STUDENT';

  const loadWorkspaceData = useCallback(async (userProfile: UserProfile) => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const isAdmin = userProfile.role === 'ADMIN';
      const [refData, cmpList, notifList, logList, usersList] = await Promise.all([
        fetchReferenceData(),
        fetchComplaintsForRole(userProfile.uid, userProfile.role),
        fetchNotifications(userProfile.uid, isAdmin),
        fetchAutomationLogs(userProfile.uid, isAdmin),
        isAdmin ? fetchAllUsersAdmin() : Promise.resolve([]),
      ]);

      setCategories(refData.categories);
      setBlocks(refData.blocks);
      setStaffRoster(refData.staff);
      setSeeded(refData.seeded);
      setComplaints(cmpList);
      setNotifications(notifList);
      setAutomationLogs(logList);
      setAllUsers(usersList);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const ensured = await ensureUserProfile(user);
        setProfile(ensured);
        setAuthReady(true);
        await loadWorkspaceData(ensured);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to initialize user profile.');
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [loadWorkspaceData]);

  const handleRefresh = useCallback(async () => {
    if (!firebaseUser) return;
    const latestProfile = await ensureUserProfile(firebaseUser);
    setProfile(latestProfile);
    await loadWorkspaceData(latestProfile);
  }, [firebaseUser, loadWorkspaceData]);

  const handleSeedDemo = async () => {
    if (!profile || profile.role !== 'ADMIN') return;
    setSeeding(true);
    setLoadError(null);
    try {
      await seedCampusDemoDataset(profile);
      await loadWorkspaceData(profile);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to seed campus dataset.');
    } finally {
      setSeeding(false);
    }
  };

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const selectedComplaint = useMemo(
    () => complaints.find((c) => c.id === selectedComplaintId) || null,
    [complaints, selectedComplaintId],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Loading Hostel Operations Desk...
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <AuthGate />;
  }

  const navItems: Array<{ key: NavKey; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { key: 'OVERVIEW', label: 'Overview', icon: LayoutDashboard },
    { key: 'SUBMIT', label: 'Submit Complaint', icon: Plus },
    { key: 'COMPLAINTS', label: 'Complaints', icon: ClipboardList },
    ...(effectiveRole === 'ADMIN'
      ? [
          { key: 'ANALYTICS' as const, label: 'Analytics & AI', icon: BarChart3 },
          { key: 'AUTOMATION' as const, label: 'Automation & n8n', icon: Workflow },
          { key: 'ADMIN' as const, label: 'Administration', icon: Settings },
        ]
      : effectiveRole === 'STAFF'
        ? [{ key: 'AUTOMATION' as const, label: 'SLA & Automation', icon: Workflow }]
        : []),
    { key: 'NOTIFICATIONS', label: 'Notifications', icon: Bell, badge: unreadCount },
    { key: 'PROFILE', label: 'Profile', icon: UserIcon },
  ];

  const pageTitleMap: Record<NavKey, string> = {
    OVERVIEW:
      effectiveRole === 'ADMIN'
        ? 'Warden Overview'
        : effectiveRole === 'STAFF'
          ? 'Staff Maintenance Desk'
          : 'Student Dashboard',
    SUBMIT: 'Submit Complaint',
    COMPLAINTS: selectedComplaint ? selectedComplaint.complaintNumber : 'Complaint Register',
    ANALYTICS: 'Analytics & AI Insights',
    AUTOMATION: 'n8n Workflow Automation',
    ADMIN: 'Campus Administration',
    NOTIFICATIONS: 'Notifications',
    PROFILE: 'Account Profile',
  };

  const navigateTo = (target: NavKey) => {
    setNav(target);
    setSelectedComplaintId(null);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-150 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Building2 className="w-5 h-5 text-blue-900 shrink-0" />
              <span className="text-sm font-bold text-slate-900 tracking-tight truncate">
                Hostel Desk
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = nav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigateTo(item.key)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 text-blue-900'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="font-mono text-[11px] font-bold text-red-700 tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: Account & Admin Perspective Switcher */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          {profile.role === 'ADMIN' && (
            <div>
              <div className="text-[11px] font-medium text-slate-500 mb-1.5">Portal View</div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                {(['ADMIN', 'STAFF', 'STUDENT'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRoleViewOverride(r === 'ADMIN' ? null : r);
                      if (r !== 'ADMIN' && (nav === 'ANALYTICS' || nav === 'ADMIN')) {
                        setNav('OVERVIEW');
                      }
                    }}
                    className={`py-1 text-[10px] font-semibold rounded-sm transition-colors cursor-pointer ${
                      effectiveRole === r
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r === 'ADMIN' ? 'Admin' : r === 'STAFF' ? 'Staff' : 'Student'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">{profile.displayName}</div>
              <div className="text-[11px] text-slate-500 font-mono truncate">{effectiveRole}</div>
            </div>
            <button
              type="button"
              onClick={() => signOut(auth)}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 text-slate-500 hover:text-red-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Hostel Desk</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-bold text-slate-900 truncate">{pageTitleMap[nav]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('SUBMIT')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Complaint
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {loadError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center justify-between gap-4">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={handleRefresh}
                className="font-semibold underline whitespace-nowrap cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {loadingData && complaints.length === 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : selectedComplaint ? (
            <ComplaintDetailView
              complaint={selectedComplaint}
              profile={profile}
              effectiveRole={effectiveRole}
              staffRoster={staffRoster}
              onBack={() => setSelectedComplaintId(null)}
              onRefresh={handleRefresh}
            />
          ) : nav === 'OVERVIEW' ? (
            <OverviewView
              role={effectiveRole}
              isActualAdmin={profile.role === 'ADMIN'}
              seeded={seeded}
              seeding={seeding}
              complaints={complaints}
              onSeedDemo={handleSeedDemo}
              onSelectComplaint={(id) => {
                setSelectedComplaintId(id);
                setNav('COMPLAINTS');
              }}
              onNewComplaint={() => navigateTo('SUBMIT')}
              onGoToComplaints={(filter = 'ALL') => {
                setQuickFilter(filter);
                navigateTo('COMPLAINTS');
              }}
              onGoToAnalytics={() => navigateTo('ANALYTICS')}
            />
          ) : nav === 'SUBMIT' ? (
            <SubmitComplaintView
              profile={profile}
              categories={categories}
              blocks={blocks}
              staffRoster={staffRoster}
              existingComplaints={complaints}
              onCreated={() => {
                handleRefresh();
              }}
              onViewComplaint={(id) => {
                setSelectedComplaintId(id);
                setNav('COMPLAINTS');
              }}
            />
          ) : nav === 'COMPLAINTS' ? (
            <ComplaintsListView
              complaints={complaints}
              categories={categories}
              blocks={blocks}
              initialQuickFilter={quickFilter}
              onSelect={(id) => setSelectedComplaintId(id)}
              onNewComplaint={() => navigateTo('SUBMIT')}
            />
          ) : nav === 'ANALYTICS' ? (
            <AnalyticsView complaints={complaints} staffRoster={staffRoster} />
          ) : nav === 'AUTOMATION' ? (
            <AutomationView logs={automationLogs} />
          ) : nav === 'ADMIN' ? (
            <AdminManagementView
              categories={categories}
              blocks={blocks}
              staffRoster={staffRoster}
              users={allUsers}
              seeded={seeded}
              seeding={seeding}
              onSeedDemo={handleSeedDemo}
              onRefreshAll={handleRefresh}
            />
          ) : nav === 'NOTIFICATIONS' ? (
            <NotificationsView
              notifications={notifications}
              onMarkRead={async (id) => {
                await markNotificationRead(id);
                await handleRefresh();
              }}
              onOpenComplaint={(id) => {
                setSelectedComplaintId(id);
                setNav('COMPLAINTS');
              }}
            />
          ) : (
            <ProfileView profile={profile} blocks={blocks} onUpdated={handleRefresh} />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HostelPortalApp />
    </ErrorBoundary>
  );
}

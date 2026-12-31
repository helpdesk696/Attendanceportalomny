import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS } from '../../lib/config';
import type { EmployeeRecord, Profile, SiteRecord, UserRole } from '../../types/attendance';

interface AccountsManagerProps {
  profiles: Profile[];
  employees: EmployeeRecord[];
  sites: SiteRecord[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

function generateTempPassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b, i) => {
    if (i === 0) return letters[b % letters.length];
    if (i === 1) return digits[b % digits.length];
    return all[b % all.length];
  });
  return chars.join('');
}

function suggestedScreenUsername(siteSlug: string): string {
  if (siteSlug.includes('souq')) return 'screen.souq';
  if (siteSlug.includes('emaar')) return 'screen.emaar';
  if (siteSlug.includes('first')) return 'screen.firstave';
  if (siteSlug.includes('office')) return 'screen.omnypark';
  return `screen.${siteSlug.replace(/[^a-z0-9]/g, '').slice(0, 16)}`;
}

type CreateMode = 'existing-employee' | 'new-employee' | 'hr' | 'branch_screen' | 'admin';

export function AccountsManager({
  profiles,
  employees,
  sites,
  isAdmin,
  onRefresh,
}: AccountsManagerProps) {
  const { profile: currentUser, invokeManageUsers } = useAuth();

  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
    copyPassword?: string;
    copyUsername?: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<CreateMode>('existing-employee');
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [primarySiteId, setPrimarySiteId] = useState('');
  const [assignedSiteId, setAssignedSiteId] = useState('');
  const [isReliever, setIsReliever] = useState(false);
  const [tempPassword, setTempPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<Profile | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // Edit user modal state
  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('employee');
  const [editAssignedSiteId, setEditAssignedSiteId] = useState('');

  const siteById = useMemo(() => {
    const map: Record<string, SiteRecord> = {};
    for (const s of sites) map[s.id] = s;
    return map;
  }, [sites]);

  const employeeById = useMemo(() => {
    const map: Record<string, EmployeeRecord> = {};
    for (const e of employees) map[e.id] = e;
    return map;
  }, [employees]);

  const unlinkedEmployees = useMemo(
    () => employees.filter((e) => !e.userId),
    [employees]
  );

  const filteredProfiles = useMemo(
    () =>
      roleFilter === 'all'
        ? profiles
        : profiles.filter((p) => p.role === roleFilter),
    [profiles, roleFilter]
  );

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const openCreateModal = (mode: CreateMode, employee?: EmployeeRecord) => {
    setFormError(null);
    setCreateMode(mode);
    setTempPassword(generateTempPassword());
    setIsReliever(false);

    if (mode === 'existing-employee') {
      const target = employee ?? unlinkedEmployees[0];
      if (target) {
        setSelectedEmpId(target.id);
        setUsername(target.username);
        setFullName(target.fullName);
        setPrimarySiteId(target.primarySiteId);
      } else {
        setSelectedEmpId('');
        setUsername('');
        setFullName('');
        setPrimarySiteId(sites[0]?.id ?? '');
      }
      setAssignedSiteId('');
    } else if (mode === 'branch_screen') {
      const firstSite = sites[0];
      setSelectedEmpId('');
      setAssignedSiteId(firstSite?.id ?? '');
      setUsername(firstSite ? suggestedScreenUsername(firstSite.slug) : 'screen.site');
      setFullName(firstSite ? `${firstSite.name} Screen` : 'Branch Screen');
      setPrimarySiteId('');
    } else if (mode === 'hr') {
      setSelectedEmpId('');
      setUsername('');
      setFullName('');
      setAssignedSiteId('');
      setPrimarySiteId('');
    } else if (mode === 'admin') {
      setSelectedEmpId('');
      setUsername('');
      setFullName('');
      setAssignedSiteId('');
      setPrimarySiteId('');
    } else {
      setSelectedEmpId('');
      setUsername('');
      setFullName('');
      setPrimarySiteId(sites[0]?.id ?? '');
      setAssignedSiteId('');
    }
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const role: UserRole =
      createMode === 'existing-employee' || createMode === 'new-employee'
        ? 'employee'
        : createMode;

    setSubmitting(true);
    const res = await invokeManageUsers({
      action: 'create_user',
      username: username.trim().toLowerCase(),
      fullName: fullName.trim(),
      role,
      tempPassword,
      employeeId: createMode === 'existing-employee' ? selectedEmpId : undefined,
      primarySiteId: createMode === 'new-employee' ? primarySiteId : undefined,
      isReliever: createMode === 'new-employee' ? isReliever : undefined,
      assignedSiteId: createMode === 'branch_screen' ? assignedSiteId : undefined,
    });
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    const createdUsername = username.trim().toLowerCase();
    const createdTempPw = tempPassword;
    setCreateOpen(false);
    setTempPassword('');
    setBanner({
      type: 'success',
      message: `Account created for "${createdUsername}". Share the temporary password privately — they will be required to change it on first login.`,
      copyUsername: createdUsername,
      copyPassword: createdTempPw,
    });
    await onRefresh();
  };

  const openResetModal = (target: Profile) => {
    setFormError(null);
    setResetTarget(target);
    setResetPasswordVal(generateTempPassword());
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setFormError(null);
    setSubmitting(true);
    const res = await invokeManageUsers({
      action: 'reset_password',
      userId: resetTarget.id,
      tempPassword: resetPasswordVal,
    });
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    const savedPw = resetPasswordVal;
    const savedUser = resetTarget.username;
    setResetTarget(null);
    setResetPasswordVal('');
    setBanner({
      type: 'success',
      message: `Password reset for "${savedUser}". They will be prompted to set a new private password on next login.`,
      copyUsername: savedUser,
      copyPassword: savedPw,
    });
    await onRefresh();
  };

  const openEditModal = (target: Profile) => {
    setFormError(null);
    setEditTarget(target);
    setEditFullName(target.fullName);
    setEditRole(target.role);
    setEditAssignedSiteId(target.assignedSiteId ?? sites[0]?.id ?? '');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setFormError(null);
    setSubmitting(true);
    const res = await invokeManageUsers({
      action: 'update_user',
      userId: editTarget.id,
      fullName: editFullName.trim(),
      role: editRole,
      assignedSiteId: editRole === 'branch_screen' ? editAssignedSiteId : null,
    });
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    const updatedName = editTarget.username;
    setEditTarget(null);
    setBanner({ type: 'success', message: `Updated account "${updatedName}".` });
    await onRefresh();
  };

  const handleToggleActive = async (target: Profile) => {
    const nextActive = !target.isActive;
    setBanner(null);
    const res = await invokeManageUsers({
      action: 'set_active',
      userId: target.id,
      isActive: nextActive,
    });
    if (!res.ok) {
      setBanner({ type: 'error', message: res.error });
      return;
    }
    setBanner({
      type: 'success',
      message: nextActive
        ? `Account "${target.username}" has been reactivated.`
        : `Account "${target.username}" has been deactivated and blocked from signing in.`,
    });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
            Accounts &amp; logins
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Create logins for staff, HR, and each site&apos;s Branch QR display. Every new
            account is forced to choose a private password on first login.
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateModal('new-employee')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New employee</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('branch_screen')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Branch QR login</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('hr')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add HR login</span>
            </button>
          </div>
        )}
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-600">
          You are signed in as HR (read-only). Only Admin accounts can create logins, reset
          passwords, or deactivate staff.
        </div>
      )}

      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3.5 text-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-medium">{banner.message}</p>
            {banner.copyPassword && banner.copyUsername && (
              <p className="font-mono text-xs text-emerald-900">
                Username: <strong>{banner.copyUsername}</strong> · Temp password:{' '}
                <strong>{banner.copyPassword}</strong>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {banner.copyPassword && (
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    `Username: ${banner.copyUsername}\nTemporary password: ${banner.copyPassword}`,
                    'banner-creds'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
              >
                {copiedId === 'banner-creds' ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy details</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss notice"
              className="rounded-lg p-1 text-zinc-500 hover:bg-white/60 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {isAdmin && unlinkedEmployees.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">
                Seeded staff without a login yet ({unlinkedEmployees.length})
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Click Create login next to any employee to link their existing schedule.
              </p>
            </div>
          </div>

          <div className="divide-y divide-zinc-100">
            {unlinkedEmployees.map((emp) => {
              const site = siteById[emp.primarySiteId];
              return (
                <div
                  key={emp.id}
                  className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-zinc-50"
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{emp.fullName}</p>
                    <p className="text-xs text-zinc-500">
                      <span className="font-mono">{emp.username}</span> ·{' '}
                      {site?.name ?? 'Site'}
                      {emp.isReliever ? ' · Reliever' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateModal('existing-employee', emp)}
                    className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Create login</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-bold text-zinc-950">
            Active &amp; inactive accounts ({filteredProfiles.length})
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'admin', 'hr', 'employee', 'branch_screen'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  roleFilter === r
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {r === 'all' ? 'All' : ROLE_LABELS[r]}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
              <tr>
                <th className="py-3 px-6">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Site</th>
                <th className="py-3 px-4">Status</th>
                {isAdmin && <th className="py-3 px-6 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredProfiles.map((acc) => {
                const isSelf = acc.id === currentUser?.id;
                const linkedEmp = acc.employeeId ? employeeById[acc.employeeId] : null;
                const siteName = acc.assignedSiteId
                  ? siteById[acc.assignedSiteId]?.name
                  : linkedEmp
                    ? siteById[linkedEmp.primarySiteId]?.name
                    : 'All sites';

                return (
                  <tr key={acc.id} className="hover:bg-zinc-50 transition-colors">
                    <td className="py-3.5 px-6">
                      <p className="font-semibold text-zinc-900">
                        {acc.fullName}
                        {isSelf && (
                          <span className="ml-2 text-xs font-medium text-emerald-700">
                            (You)
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-xs text-zinc-500">{acc.username}</p>
                    </td>
                    <td className="py-3.5 px-4 text-zinc-700 font-medium">
                      {ROLE_LABELS[acc.role]}
                    </td>
                    <td className="py-3.5 px-4 text-zinc-600">{siteName ?? '—'}</td>
                    <td className="py-3.5 px-4 text-xs">
                      <p
                        className={`font-semibold ${
                          acc.isActive ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {acc.isActive ? 'Active' : 'Deactivated'}
                      </p>
                      {acc.isActive && acc.mustChangePassword && (
                        <p className="text-zinc-500">Must change password</p>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(acc)}
                            title="Edit account"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openResetModal(acc)}
                            title="Reset password"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
                          >
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(acc)}
                              title={acc.isActive ? 'Deactivate account' : 'Reactivate account'}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer ${
                                acc.isActive
                                  ? 'border-zinc-200 bg-white text-zinc-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {acc.isActive ? (
                                <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
              {filteredProfiles.length === 0 && (
                <tr>
                  <td
                    colSpan={isAdmin ? 5 : 4}
                    className="py-10 px-6 text-center text-sm text-zinc-500"
                  >
                    No accounts match this filter yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-bold text-zinc-950">
                {createMode === 'existing-employee' && 'Create employee login'}
                {createMode === 'new-employee' && 'Add new employee & login'}
                {createMode === 'branch_screen' && 'Create Branch QR login'}
                {createMode === 'hr' && 'Create HR login'}
                {createMode === 'admin' && 'Create Admin login'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
              {createMode === 'branch_screen' && (
                <div>
                  <label
                    htmlFor="create-assigned-site"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Assigned site (locked to this site&apos;s QR)
                  </label>
                  <select
                    id="create-assigned-site"
                    value={assignedSiteId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setAssignedSiteId(nextId);
                      const site = siteById[nextId];
                      if (site) {
                        setUsername(suggestedScreenUsername(site.slug));
                        setFullName(`${site.name} Screen`);
                      }
                    }}
                    className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="create-full-name"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Full name
                </label>
                <input
                  id="create-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 px-3 text-sm text-zinc-950 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="create-username"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Username (lowercase, no spaces)
                </label>
                <input
                  id="create-username"
                  type="text"
                  required
                  readOnly={createMode === 'existing-employee'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder="e.g. stewart.robles"
                  className={`mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 px-3 font-mono text-sm text-zinc-950 focus:border-zinc-900 focus:outline-none ${
                    createMode === 'existing-employee' ? 'bg-zinc-100 text-zinc-600' : ''
                  }`}
                />
              </div>

              {createMode === 'new-employee' && (
                <>
                  <div>
                    <label
                      htmlFor="create-primary-site"
                      className="block text-xs font-semibold text-zinc-700"
                    >
                      Primary site
                    </label>
                    <select
                      id="create-primary-site"
                      value={primarySiteId}
                      onChange={(e) => setPrimarySiteId(e.target.value)}
                      className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    >
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-zinc-700">
                    <input
                      type="checkbox"
                      checked={isReliever}
                      onChange={(e) => setIsReliever(e.target.checked)}
                      className="rounded border-zinc-300"
                    />
                    <span>Reliever (works multiple sites)</span>
                  </label>
                </>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="create-temp-password"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Temporary password
                  </label>
                  <button
                    type="button"
                    onClick={() => setTempPassword(generateTempPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Generate</span>
                  </button>
                </div>
                <input
                  id="create-temp-password"
                  type="text"
                  required
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 px-3 font-mono text-sm text-zinc-950 focus:border-zinc-900 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  User must replace this with a private password on first login.
                </p>
              </div>

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[38px] rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Create account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-zinc-950">Reset password</h3>
            <p className="mt-1 text-xs text-zinc-500">
              Set a new temporary password for{' '}
              <strong className="text-zinc-900">{resetTarget.fullName}</strong> (
              <span className="font-mono">{resetTarget.username}</span>). They will be
              forced to change it on next sign-in.
            </p>
            <form onSubmit={handleResetSubmit} className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="reset-temp-pw"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    New temporary password
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetPasswordVal(generateTempPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Generate</span>
                  </button>
                </div>
                <input
                  id="reset-temp-pw"
                  type="text"
                  required
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 px-3 font-mono text-sm text-zinc-950 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="min-h-[38px] rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Reset password</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-zinc-950">Edit account</h3>
            <p className="mt-1 font-mono text-xs text-zinc-500">{editTarget.username}</p>
            <form onSubmit={handleEditSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="edit-full-name"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Full name
                </label>
                <input
                  id="edit-full-name"
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 px-3 text-sm text-zinc-950 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-role"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Role
                </label>
                <select
                  id="edit-role"
                  value={editRole}
                  disabled={editTarget.id === currentUser?.id}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 disabled:bg-zinc-100 focus:border-zinc-900 focus:outline-none"
                >
                  {(['employee', 'hr', 'branch_screen', 'admin'] as const).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              {editRole === 'branch_screen' && (
                <div>
                  <label
                    htmlFor="edit-assigned-site"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    Assigned site
                  </label>
                  <select
                    id="edit-assigned-site"
                    value={editAssignedSiteId}
                    onChange={(e) => setEditAssignedSiteId(e.target.value)}
                    className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="min-h-[38px] rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

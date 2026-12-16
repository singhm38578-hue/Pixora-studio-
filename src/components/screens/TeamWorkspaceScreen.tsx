import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Crown,
  Eye,
  Info,
  Layers,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  acceptTeamInviteApi,
  createTeamApi,
  createTeamInviteApi,
  getTeamDetailsApi,
  listTeamsApi,
  removeSharedProjectApi,
  removeTeamMemberApi,
  shareProjectToTeamApi,
  TeamClientError,
  type TeamSummary,
  updateTeamMemberRoleApi,
} from '../../lib/teamClient';
import type { TeamRole, TeamWorkspace } from '../../types/workspace';
import { BetaAccessGate } from '../ui/BetaAccessGate';

const ROLE_META: Record<TeamRole, { label: string; badge: string; description: string }> = {
  owner: {
    label: 'Owner',
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    description: 'Full workspace control, member roles, and shared designs.',
  },
  admin: {
    label: 'Admin',
    badge: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    description: 'Invite members, update editor/viewer roles, and manage shared designs.',
  },
  editor: {
    label: 'Editor',
    badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    description: 'View workspace and share or update team designs.',
  },
  viewer: {
    label: 'Viewer',
    badge: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-500/15 dark:text-zinc-300 dark:border-zinc-500/30',
    description: 'Read-only access to shared team designs and member directory.',
  },
};

export const TeamWorkspaceScreen: React.FC = () => {
  const { firebaseUser: user, betaAccess, signInWithGoogle } = useAuth();
  const { projects, pushToast } = useWorkspace();

  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [activeTeam, setActiveTeam] = useState<TeamWorkspace | null>(null);

  const [loadingTeams, setLoadingTeams] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    code: string;
    message: string;
    command?: string;
  } | null>(null);

  // Create team form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamDescription, setTeamDescription] = useState('');
  const [creatingTeam, setCreatingTeam] = useState(false);

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<TeamRole, 'owner'>>('editor');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [lastCreatedInvite, setLastCreatedInvite] = useState<{
    email: string;
    inviteUrl: string;
    notice: string;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Share design selector
  const [projectToShareId, setProjectToShareId] = useState('');
  const [sharingProject, setSharingProject] = useState(false);

  // URL invite query param (?team=...&invite=...)
  const pendingUrlInvite = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const team = params.get('team');
    const invite = params.get('invite');
    if (team && invite) return { teamId: team, inviteId: invite };
    return null;
  }, []);
  const [acceptingInvite, setAcceptingInvite] = useState(false);
  const [inviteAcceptedDone, setInviteAcceptedDone] = useState(false);

  const handleApiError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof TeamClientError) {
      setErrorBanner({
        code: err.code,
        message: err.message,
        command: typeof err.details?.command === 'string' ? err.details.command : undefined,
      });
      return;
    }
    setErrorBanner({
      code: 'UNKNOWN_ERROR',
      message: err instanceof Error ? err.message : fallback,
    });
  }, []);

  const loadTeams = useCallback(async () => {
    if (!user) return;
    setLoadingTeams(true);
    setErrorBanner(null);
    try {
      const list = await listTeamsApi();
      setTeams(list);
      setSelectedTeamId((curr) => {
        if (curr && list.some((t) => t.id === curr)) return curr;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      handleApiError(err, 'Could not load your team workspaces.');
    } finally {
      setLoadingTeams(false);
    }
  }, [user, handleApiError]);

  const loadTeamDetail = useCallback(
    async (teamId: string) => {
      if (!user) return;
      setLoadingDetail(true);
      setErrorBanner(null);
      try {
        const detail = await getTeamDetailsApi(teamId);
        setActiveTeam(detail);
      } catch (err) {
        setActiveTeam(null);
        handleApiError(err, 'Could not load team workspace details.');
      } finally {
        setLoadingDetail(false);
      }
    },
    [user, handleApiError]
  );

  useEffect(() => {
    if (user && betaAccess.allowed) {
      void loadTeams();
    } else {
      setTeams([]);
      setSelectedTeamId(null);
      setActiveTeam(null);
    }
  }, [user, betaAccess.allowed, loadTeams]);

  useEffect(() => {
    if (user && betaAccess.allowed && selectedTeamId) {
      void loadTeamDetail(selectedTeamId);
    } else {
      setActiveTeam(null);
    }
  }, [user, betaAccess.allowed, selectedTeamId, loadTeamDetail]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    setCreatingTeam(true);
    setErrorBanner(null);
    try {
      const created = await createTeamApi({
        name: teamName.trim(),
        description: teamDescription.trim(),
        displayName: user?.displayName || undefined,
      });
      setTeamName('');
      setTeamDescription('');
      setShowCreateForm(false);
      setActiveTeam(created);
      setSelectedTeamId(created.id);
      await loadTeams();
      pushToast({
        title: 'Team workspace created',
        description: `"${created.name}" is ready with you as Owner.`,
        tone: 'success',
      });
    } catch (err) {
      handleApiError(err, 'Failed to create team workspace.');
    } finally {
      setCreatingTeam(false);
    }
  };

  const handleAcceptPendingInvite = async () => {
    if (!pendingUrlInvite) return;
    setAcceptingInvite(true);
    setErrorBanner(null);
    try {
      const res = await acceptTeamInviteApi(
        pendingUrlInvite.teamId,
        pendingUrlInvite.inviteId,
        user?.displayName || undefined
      );
      setInviteAcceptedDone(true);
      setSelectedTeamId(res.teamId);
      await loadTeams();
      await loadTeamDetail(res.teamId);
      pushToast({
        title: 'Joined team workspace',
        description: `You joined with the ${ROLE_META[res.role].label} role.`,
        tone: 'success',
      });
      // Clean invite params from URL
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/teams');
      }
    } catch (err) {
      handleApiError(err, 'Could not accept this invite.');
    } finally {
      setAcceptingInvite(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !inviteEmail.trim()) return;
    setSendingInvite(true);
    setErrorBanner(null);
    try {
      const res = await createTeamInviteApi(activeTeam.id, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteEmail('');
      setLastCreatedInvite({
        email: res.invite.email,
        inviteUrl: res.inviteUrl,
        notice: res.notice,
      });
      await loadTeamDetail(activeTeam.id);
      pushToast({
        title: 'Invite link generated',
        description: `Copy the invite link and share it with ${res.invite.email}.`,
        tone: 'success',
      });
    } catch (err) {
      handleApiError(err, 'Could not create team invite.');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRoleChange = async (memberUid: string, nextRole: Exclude<TeamRole, 'owner'>) => {
    if (!activeTeam) return;
    setErrorBanner(null);
    try {
      await updateTeamMemberRoleApi(activeTeam.id, memberUid, nextRole);
      await loadTeamDetail(activeTeam.id);
      pushToast({
        title: 'Member role updated',
        description: `Assigned ${ROLE_META[nextRole].label} permissions.`,
        tone: 'success',
      });
    } catch (err) {
      handleApiError(err, 'Could not update member role.');
    }
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (!activeTeam) return;
    setErrorBanner(null);
    try {
      await removeTeamMemberApi(activeTeam.id, memberUid);
      if (memberUid === user?.uid) {
        setSelectedTeamId(null);
        setActiveTeam(null);
        await loadTeams();
      } else {
        await loadTeamDetail(activeTeam.id);
      }
      pushToast({
        title: 'Member removed',
        tone: 'neutral',
      });
    } catch (err) {
      handleApiError(err, 'Could not remove team member.');
    }
  };

  const handleShareProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !projectToShareId) return;
    const project = projects.find((p) => p.id === projectToShareId);
    if (!project) return;
    setSharingProject(true);
    setErrorBanner(null);
    try {
      await shareProjectToTeamApi(activeTeam.id, {
        projectId: project.id,
        name: project.title,
        formatLabel: project.formatLabel,
        width: project.width,
        height: project.height,
        thumbnail: project.thumbnailDataUrl,
      });
      setProjectToShareId('');
      await loadTeamDetail(activeTeam.id);
      pushToast({
        title: 'Design shared to team',
        description: `"${project.title}" is now visible to ${activeTeam.name} members.`,
        tone: 'success',
      });
    } catch (err) {
      handleApiError(err, 'Could not share design with team.');
    } finally {
      setSharingProject(false);
    }
  };

  const handleRemoveSharedProject = async (projectId: string) => {
    if (!activeTeam) return;
    setErrorBanner(null);
    try {
      await removeSharedProjectApi(activeTeam.id, projectId);
      await loadTeamDetail(activeTeam.id);
    } catch (err) {
      handleApiError(err, 'Could not remove shared design.');
    }
  };

  const handleCopyInviteLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const canManage = activeTeam ? activeTeam.currentUserRole === 'owner' || activeTeam.currentUserRole === 'admin' : false;
  const canEdit = activeTeam ? activeTeam.currentUserRole !== 'viewer' : false;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E4E8] pb-5 dark:border-[#272732]">
        <div>
          <div className="flex items-center gap-2 text-[#6D28D9] dark:text-[#A78BFA] text-xs font-semibold uppercase tracking-wider mb-1">
            <Users className="w-4 h-4" />
            Role-Based Team Workspaces
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B] tracking-tight dark:text-[#F4F4F5]">
            Team Collaboration
          </h1>
          <p className="text-sm text-[#52525B] mt-1 dark:text-[#B4B4C0]">
            Create isolated team workspaces, invite teammates by email with Owner, Admin, Editor, or Viewer roles, and share PIXORA designs securely.
          </p>
        </div>

        {user && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadTeams()}
              disabled={loadingTeams}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E8] bg-white hover:bg-[#F4F4F6] text-xs font-medium text-[#18181B] transition-colors dark:border-[#272732] dark:bg-[#15151B] dark:hover:bg-[#1C1C24] dark:text-[#F4F4F5]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTeams ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              data-testid="teams-create-btn"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-xs sm:text-sm font-semibold text-white transition-colors dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              <Plus className="w-4 h-4" />
              New Team Workspace
            </button>
          </div>
        )}
      </div>

      {/* Honest Security & Email Delivery Disclosure */}
      <div className="rounded-xl border border-[#E4E4E8] bg-white p-3.5 flex items-start gap-3 dark:border-[#272732] dark:bg-[#15151B]">
        <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <p className="text-xs text-[#52525B] dark:text-[#B4B4C0] leading-relaxed">
          <strong className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Server &amp; Database RBAC Enforced:</strong> Every team request verifies your Firebase ID token and workspace membership on the server and in Firestore rules. Knowing a workspace URL never grants access. Outbound invite emails require an external email provider (SMTP/Resend/SendGrid) — until configured, invites generate a verified link locked to the invited teammate&apos;s email address.
        </p>
      </div>

      {/* Pending URL Invite Banner */}
      {pendingUrlInvite && !inviteAcceptedDone && (
        <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 dark:border-violet-500/35 dark:bg-violet-500/10">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#18181B] dark:text-white">You have a pending team invite</p>
            <p className="text-xs text-[#5B21B6] dark:text-violet-200">
              {user
                ? `Signed in as ${user.email}. Click accept to verify your email against the invite and join workspace ${pendingUrlInvite.teamId}.`
                : 'Sign in with Google using the invited email address to accept this team workspace invite.'}
            </p>
          </div>
          {user ? (
            <button
              type="button"
              disabled={acceptingInvite}
              onClick={() => void handleAcceptPendingInvite()}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-xs font-semibold text-white disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              {acceptingInvite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              Accept Team Invite
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="shrink-0 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-xs font-semibold text-white dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              Sign in with Google
            </button>
          )}
        </div>
      )}

      {/* Error Banner (including honest Firestore Rules Deployment requirement) */}
      {errorBanner && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2 dark:border-amber-500/35 dark:bg-amber-500/10">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-amber-900 dark:text-amber-100">
              <p className="font-semibold text-amber-950 dark:text-amber-200">{errorBanner.message}</p>
              {errorBanner.command && (
                <p className="text-amber-900 dark:text-amber-100/90">
                  Run this command from your Firebase CLI to publish the updated team rules:{' '}
                  <code className="bg-amber-100 px-2 py-0.5 rounded font-mono text-[11px] text-amber-950 dark:bg-black/40 dark:text-amber-200">
                    {errorBanner.command}
                  </code>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unauthenticated / Closed-Beta Allowlist Gate */}
      {!user ? (
        <div className="rounded-2xl border border-[#E4E4E8] bg-white p-8 sm:p-12 text-center space-y-4 dark:border-[#272732] dark:bg-[#15151B]">
          <div className="w-12 h-12 rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] flex items-center justify-center mx-auto dark:bg-violet-500/15 dark:border-violet-500/30">
            <Users className="w-6 h-6 text-[#6D28D9] dark:text-violet-400" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">Sign in to access Team Workspaces</h2>
            <p className="text-xs text-[#52525B] leading-relaxed dark:text-[#B4B4C0]">
              Team collaboration requires a verified Google account so the server and Firestore can strictly enforce Owner, Admin, Editor, and Viewer permissions.
            </p>
          </div>
          <button
            type="button"
            data-testid="teams-signin-btn"
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-sm font-semibold text-white transition-colors dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            Sign in with Google
          </button>
        </div>
      ) : betaAccess.checked && !betaAccess.allowed ? (
        <BetaAccessGate featureName="Team Collaboration Workspaces" />
      ) : (
        <>
          {/* Create Team Workspace Form */}
          {showCreateForm && (
            <form
              onSubmit={handleCreateTeam}
              className="rounded-2xl border border-[#DDD6FE] bg-white p-5 space-y-4 dark:border-violet-500/30 dark:bg-[#15151B]"
            >
              <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">Create New Team Workspace</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Workspace Name *</label>
                  <input
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g., Festive Retail Studio"
                    className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Description (optional)</label>
                  <input
                    type="text"
                    value={teamDescription}
                    onChange={(e) => setTeamDescription(e.target.value)}
                    placeholder="Campaign posters, shop offers & social creatives"
                    className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-violet-500"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#E4E4E8] text-xs text-[#52525B] hover:text-[#18181B] dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTeam}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                >
                  {creatingTeam && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Create Workspace
                </button>
              </div>
            </form>
          )}

          {/* Main Workspace Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Sidebar: Your Teams */}
            <div className="lg:col-span-4 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#71717A] dark:text-[#8A8A98]">
                Your Workspaces ({teams.length})
              </h2>

              {loadingTeams ? (
                <div className="rounded-xl border border-[#E4E4E8] bg-white p-6 flex items-center justify-center gap-2 text-xs text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#8A8A98]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading teams...
                </div>
              ) : teams.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D4D4DC] bg-white p-6 text-center space-y-2 dark:border-white/10 dark:bg-[#15151B]">
                  <Users className="w-7 h-7 text-[#71717A] mx-auto dark:text-slate-600" />
                  <p className="text-sm font-medium text-[#18181B] dark:text-slate-200">No team workspaces yet</p>
                  <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">
                    Create a workspace to collaborate with your shop staff, designers, or clients.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {teams.map((t) => {
                    const selected = t.id === selectedTeamId;
                    const roleMeta = ROLE_META[t.currentUserRole];
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedTeamId(t.id);
                          setLastCreatedInvite(null);
                        }}
                        className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                          selected
                            ? 'border-[#6D28D9] bg-[#F5F3FF] dark:border-violet-500 dark:bg-violet-500/15'
                            : 'border-[#E4E4E8] bg-white hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#18181B] truncate dark:text-white">{t.name}</span>
                          <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${roleMeta.badge}`}>
                            {roleMeta.label}
                          </span>
                        </div>
                        {t.description && (
                          <p className="text-xs text-[#52525B] mt-1 line-clamp-2 dark:text-[#B4B4C0]">{t.description}</p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Role Matrix Reference */}
              <div className="rounded-xl border border-[#E4E4E8] bg-white p-4 space-y-2.5 dark:border-[#272732] dark:bg-[#15151B]">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#71717A] dark:text-[#8A8A98]">
                  Permission Roles
                </h3>
                {(['owner', 'admin', 'editor', 'viewer'] as TeamRole[]).map((role) => (
                  <div key={role} className="flex items-start gap-2 text-xs">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 ${ROLE_META[role].badge}`}>
                      {ROLE_META[role].label}
                    </span>
                    <span className="text-[#52525B] leading-snug dark:text-[#B4B4C0]">{ROLE_META[role].description}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Active Workspace Details */}
            <div className="lg:col-span-8 space-y-5">
              {loadingDetail ? (
                <div className="rounded-2xl border border-[#E4E4E8] bg-white p-12 flex items-center justify-center gap-2 text-sm text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#8A8A98]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#6D28D9] dark:text-violet-400" />
                  Loading workspace details...
                </div>
              ) : !activeTeam ? (
                <div className="rounded-2xl border border-dashed border-[#D4D4DC] bg-white p-12 text-center space-y-2 dark:border-white/10 dark:bg-[#15151B]">
                  <Shield className="w-8 h-8 text-[#71717A] mx-auto dark:text-slate-600" />
                  <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">Select or create a team workspace</h3>
                  <p className="text-xs text-[#71717A] max-w-md mx-auto dark:text-[#8A8A98]">
                    Each team workspace is isolated in Firestore. Only verified members can view shared designs or manage teammates.
                  </p>
                </div>
              ) : (
                <>
                  {/* Workspace Summary Card */}
                  <div className="rounded-2xl border border-[#E4E4E8] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 dark:border-[#272732] dark:bg-[#15151B]">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl font-bold text-[#18181B] dark:text-[#F4F4F5]">{activeTeam.name}</h2>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                            ROLE_META[activeTeam.currentUserRole].badge
                          }`}
                        >
                          Your role: {ROLE_META[activeTeam.currentUserRole].label}
                        </span>
                      </div>
                      {activeTeam.description && (
                        <p className="text-xs text-[#52525B] mt-1 dark:text-[#B4B4C0]">{activeTeam.description}</p>
                      )}
                    </div>
                    {activeTeam.currentUserRole === 'viewer' && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-zinc-700 bg-zinc-100 border border-zinc-200 px-3 py-1.5 rounded-lg dark:text-zinc-300 dark:bg-zinc-500/15 dark:border-zinc-500/30">
                        <Eye className="w-3.5 h-3.5" />
                        Read-only access
                      </div>
                    )}
                  </div>

                  {/* Invite Member Section (Owner & Admin only) */}
                  {canManage && (
                    <div className="rounded-2xl border border-[#E4E4E8] bg-white p-5 space-y-4 dark:border-[#272732] dark:bg-[#15151B]">
                      <div className="flex items-center gap-2">
                        <UserPlus className="w-4 h-4 text-[#6D28D9] dark:text-violet-400" />
                        <h3 className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">Invite Teammate by Email</h3>
                      </div>

                      <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          type="email"
                          required
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="teammate@example.com"
                          className="sm:col-span-6 rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-violet-500"
                        />
                        <select
                          value={inviteRole}
                          onChange={(e) => setInviteRole(e.target.value as Exclude<TeamRole, 'owner'>)}
                          className="sm:col-span-3 rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:focus:border-violet-500"
                        >
                          <option value="admin">Admin</option>
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          type="submit"
                          disabled={sendingInvite}
                          className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                        >
                          {sendingInvite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                          Create Invite
                        </button>
                      </form>

                      {lastCreatedInvite && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                          <div className="flex items-start gap-2 text-xs text-emerald-900 dark:text-emerald-100">
                            <Info className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
                            <p>{lastCreatedInvite.notice}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              readOnly
                              value={lastCreatedInvite.inviteUrl}
                              className="flex-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-mono text-[#18181B] dark:border-white/10 dark:bg-black/40 dark:text-slate-200"
                            />
                            <button
                              type="button"
                              onClick={() => void handleCopyInviteLink(lastCreatedInvite.inviteUrl)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white shrink-0"
                            >
                              {copiedUrl ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedUrl ? 'Copied' : 'Copy Link'}
                            </button>
                          </div>
                        </div>
                      )}

                      {activeTeam.invites.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[#E4E4E8] dark:border-white/5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A] dark:text-[#8A8A98]">
                            Pending Invites ({activeTeam.invites.length})
                          </p>
                          <div className="space-y-1.5">
                            {activeTeam.invites.map((inv) => (
                              <div
                                key={inv.id}
                                className="flex items-center justify-between gap-2 rounded-lg bg-[#FAFAFB] border border-[#E4E4E8] px-3 py-2 text-xs dark:bg-[#0D0D11] dark:border-white/5"
                              >
                                <span className="text-[#18181B] truncate dark:text-slate-200">{inv.email}</span>
                                <span className={`px-2 py-0.5 rounded border text-[10px] ${ROLE_META[inv.role].badge}`}>
                                  {ROLE_META[inv.role].label}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Members List */}
                  <div className="rounded-2xl border border-[#E4E4E8] bg-white p-5 space-y-3 dark:border-[#272732] dark:bg-[#15151B]">
                    <h3 className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Team Members ({activeTeam.members.length})
                    </h3>
                    <div className="divide-y divide-[#E4E4E8] dark:divide-white/5">
                      {activeTeam.members.map((m) => {
                        const isSelf = m.uid === user.uid;
                        const canEditThisMember =
                          canManage &&
                          m.role !== 'owner' &&
                          !(activeTeam.currentUserRole === 'admin' && m.role === 'admin');
                        const canRemoveThisMember =
                          m.role !== 'owner' && (isSelf || canEditThisMember);

                        return (
                          <div key={m.uid} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-[#18181B] truncate dark:text-white">
                                  {m.displayName} {isSelf && <span className="text-xs text-[#71717A] dark:text-[#8A8A98]">(You)</span>}
                                </span>
                                {m.role === 'owner' && <Crown className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />}
                              </div>
                              <p className="text-xs text-[#71717A] truncate dark:text-[#8A8A98]">{m.email}</p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {canEditThisMember ? (
                                <select
                                  aria-label={`Role for ${m.email}`}
                                  value={m.role}
                                  onChange={(e) =>
                                    void handleRoleChange(
                                      m.uid,
                                      e.target.value as Exclude<TeamRole, 'owner'>
                                    )
                                  }
                                  className="text-xs bg-[#FAFAFB] border border-[#E4E4E8] rounded-lg px-2.5 py-1.5 text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:bg-[#0D0D11] dark:border-[#272732] dark:text-slate-200 dark:focus:border-violet-500"
                                >
                                  <option value="admin">Admin</option>
                                  <option value="editor">Editor</option>
                                  <option value="viewer">Viewer</option>
                                </select>
                              ) : (
                                <span className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border ${ROLE_META[m.role].badge}`}>
                                  {ROLE_META[m.role].label}
                                </span>
                              )}

                              {canRemoveThisMember && (
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveMember(m.uid)}
                                  title={isSelf ? 'Leave workspace' : `Remove ${m.email}`}
                                  className="p-1.5 rounded-lg text-[#71717A] hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/10"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Shared Designs Section */}
                  <div className="rounded-2xl border border-[#E4E4E8] bg-white p-5 space-y-4 dark:border-[#272732] dark:bg-[#15151B]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Share2 className="w-4 h-4 text-[#6D28D9] dark:text-violet-400" />
                        <h3 className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          Shared Team Designs ({activeTeam.sharedProjects.length})
                        </h3>
                      </div>

                      {canEdit && (
                        <form onSubmit={handleShareProject} className="flex items-center gap-2">
                          <select
                            value={projectToShareId}
                            onChange={(e) => setProjectToShareId(e.target.value)}
                            className="text-xs bg-[#FAFAFB] border border-[#E4E4E8] rounded-lg px-2.5 py-1.5 text-[#18181B] max-w-[210px] dark:bg-[#0D0D11] dark:border-[#272732] dark:text-slate-200"
                          >
                            <option value="">Select saved design...</option>
                            {projects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                          <button
                            type="submit"
                            disabled={!projectToShareId || sharingProject}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                          >
                            {sharingProject ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                            Share
                          </button>
                        </form>
                      )}
                    </div>

                    {activeTeam.sharedProjects.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#D4D4DC] py-10 px-4 text-center dark:border-white/10">
                        <Layers className="w-7 h-7 text-[#71717A] mx-auto mb-2 dark:text-slate-600" />
                        <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">
                          No designs shared in this workspace yet.
                          {canEdit
                            ? ' Pick one of your saved PIXORA designs above to share it with your team.'
                            : ' Owners, Admins, and Editors can share designs here.'}
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {activeTeam.sharedProjects.map((sp) => (
                          <div
                            key={sp.id}
                            className="rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] overflow-hidden flex flex-col dark:border-[#272732] dark:bg-[#0D0D11]"
                          >
                            <div className="h-36 bg-[#F4F4F6] flex items-center justify-center p-2 border-b border-[#E4E4E8] dark:bg-[#161622] dark:border-white/5">
                              {sp.thumbnail ? (
                                <img
                                  src={sp.thumbnail}
                                  alt={sp.name}
                                  className="max-h-full max-w-full object-contain rounded"
                                />
                              ) : (
                                <Layers className="w-6 h-6 text-[#71717A] dark:text-slate-500" />
                              )}
                            </div>
                            <div className="p-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#18181B] truncate dark:text-white">{sp.name}</p>
                                <p className="text-[11px] text-[#71717A] truncate dark:text-[#8A8A98]">
                                  {sp.formatLabel} · Shared by {sp.sharedByEmail || 'member'}
                                </p>
                              </div>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveSharedProject(sp.id)}
                                  title="Unshare design"
                                  className="p-1.5 rounded-lg text-[#71717A] hover:text-rose-600 hover:bg-rose-50 shrink-0 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default TeamWorkspaceScreen;

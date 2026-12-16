import crypto from 'node:crypto';
import type { VerifiedAuthUser } from './firebaseAuth.ts';
import {
  getAdminFirestore,
  getFirestoreRestBaseUrl,
  getPublicFirebaseWebConfig,
  parseFirestoreDocument,
  toFirestoreFields,
} from './firebaseAuth.ts';
import type {
  TeamInvite,
  TeamMember,
  TeamRole,
  TeamSharedProject,
  TeamWorkspace,
} from '../src/types/workspace.ts';

export class TeamServiceError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const VALID_ROLES: TeamRole[] = ['owner', 'admin', 'editor', 'viewer'];
const INVITABLE_ROLES: TeamRole[] = ['admin', 'editor', 'viewer'];

export function isValidTeamRole(role: unknown): role is TeamRole {
  return typeof role === 'string' && VALID_ROLES.includes(role as TeamRole);
}

export function canManageMembers(role: TeamRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canEditTeamProjects(role: TeamRole): boolean {
  return role === 'owner' || role === 'admin' || role === 'editor';
}

export function canChangeRole(
  actorRole: TeamRole,
  targetCurrentRole: TeamRole,
  newRole: TeamRole
): boolean {
  if (!canManageMembers(actorRole)) return false;
  if (targetCurrentRole === 'owner' || newRole === 'owner') return false;
  if (actorRole === 'admin' && targetCurrentRole === 'admin') return false;
  return INVITABLE_ROLES.includes(newRole);
}

export function canRemoveMember(
  actorRole: TeamRole,
  actorUid: string,
  targetUid: string,
  targetRole: TeamRole
): boolean {
  if (targetRole === 'owner') return false;
  if (actorUid === targetUid) return true; // Any non-owner member can leave a workspace
  if (actorRole === 'owner') return true;
  if (actorRole === 'admin' && targetRole !== 'admin') return true;
  return false;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200;
}

function isPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: unknown })?.code;
  return (
    code === 7 ||
    code === 'permission-denied' ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('status 403') ||
    msg.includes('Missing or insufficient permissions')
  );
}

function buildRulesDeploymentError(): TeamServiceError {
  const projectId = getPublicFirebaseWebConfig().projectId || 'pixora-studio-5b8dd';
  return new TeamServiceError(
    503,
    'TEAM_RULES_DEPLOYMENT_REQUIRED',
    `Team Collaboration requires the updated Firestore security rules to be deployed to Firebase project "${projectId}".`,
    {
      projectId,
      command: `firebase deploy --only firestore:rules --project ${projectId}`,
    }
  );
}

/* ---------- Low-level dual-transport Firestore helpers (Admin SDK -> Caller REST fallback) ---------- */

async function restGetDoc(
  path: string,
  rawToken: string
): Promise<{ exists: boolean; id: string; data: Record<string, unknown> | null }> {
  const clean = path.replace(/^\/+/, '');
  const res = await fetch(`${getFirestoreRestBaseUrl()}/${clean}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${rawToken}` },
  });
  if (res.status === 404) {
    return { exists: false, id: clean.split('/').pop() || '', data: null };
  }
  if (res.status === 403) {
    throw buildRulesDeploymentError();
  }
  if (!res.ok) {
    throw new TeamServiceError(502, 'FIRESTORE_ERROR', `Firestore GET ${clean} failed (${res.status})`);
  }
  const json = (await res.json()) as {
    name?: string;
    fields?: Record<string, Record<string, unknown>>;
  };
  const parsed = parseFirestoreDocument(json);
  return { exists: true, id: parsed.id, data: parsed.data };
}

async function restSetDoc(
  path: string,
  payload: Record<string, unknown>,
  rawToken: string
): Promise<void> {
  const clean = path.replace(/^\/+/, '');
  const res = await fetch(`${getFirestoreRestBaseUrl()}/${clean}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${rawToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: toFirestoreFields(payload) }),
  });
  if (res.status === 403) {
    throw buildRulesDeploymentError();
  }
  if (!res.ok) {
    throw new TeamServiceError(502, 'FIRESTORE_ERROR', `Firestore SET ${clean} failed (${res.status})`);
  }
}

async function restDeleteDoc(path: string, rawToken: string): Promise<void> {
  const clean = path.replace(/^\/+/, '');
  const res = await fetch(`${getFirestoreRestBaseUrl()}/${clean}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${rawToken}` },
  });
  if (res.status === 404) return;
  if (res.status === 403) {
    throw buildRulesDeploymentError();
  }
  if (!res.ok) {
    throw new TeamServiceError(502, 'FIRESTORE_ERROR', `Firestore DELETE ${clean} failed (${res.status})`);
  }
}

async function restListCollection(
  collectionPath: string,
  rawToken: string
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const clean = collectionPath.replace(/^\/+/, '');
  const res = await fetch(`${getFirestoreRestBaseUrl()}/${clean}?pageSize=200`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${rawToken}` },
  });
  if (res.status === 404) return [];
  if (res.status === 403) {
    throw buildRulesDeploymentError();
  }
  if (!res.ok) {
    throw new TeamServiceError(502, 'FIRESTORE_ERROR', `Firestore LIST ${clean} failed (${res.status})`);
  }
  const json = (await res.json()) as {
    documents?: Array<{ name?: string; fields?: Record<string, Record<string, unknown>> }>;
  };
  return (json.documents ?? []).map(parseFirestoreDocument);
}

async function fsGetDoc(
  path: string,
  user: VerifiedAuthUser
): Promise<{ exists: boolean; id: string; data: Record<string, unknown> | null }> {
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      const snap = await adminDb.doc(path).get();
      if (!snap.exists) {
        return { exists: false, id: snap.id, data: null };
      }
      return { exists: true, id: snap.id, data: (snap.data() as Record<string, unknown>) || {} };
    } catch (err) {
      if (!isPermissionError(err)) {
        // Fall through to caller REST on ADC/credential errors
      }
    }
  }
  return restGetDoc(path, user.rawToken);
}

async function fsSetDoc(
  path: string,
  payload: Record<string, unknown>,
  user: VerifiedAuthUser
): Promise<void> {
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      await adminDb.doc(path).set(payload, { merge: true });
      return;
    } catch {
      // Fallback to caller-authenticated REST API
    }
  }
  await restSetDoc(path, payload, user.rawToken);
}

async function fsDeleteDoc(path: string, user: VerifiedAuthUser): Promise<void> {
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      await adminDb.doc(path).delete();
      return;
    } catch {
      // Fallback to caller-authenticated REST API
    }
  }
  await restDeleteDoc(path, user.rawToken);
}

async function fsListCollection(
  collectionPath: string,
  user: VerifiedAuthUser
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      const snap = await adminDb.collection(collectionPath).limit(200).get();
      return snap.docs.map((d) => ({ id: d.id, data: (d.data() as Record<string, unknown>) || {} }));
    } catch {
      // Fallback to caller-authenticated REST API
    }
  }
  return restListCollection(collectionPath, user.rawToken);
}

/* ---------- Parsers ---------- */

function parseMember(id: string, data: Record<string, unknown>): TeamMember {
  return {
    uid: typeof data.uid === 'string' ? data.uid : id,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : 'Team Member',
    role: isValidTeamRole(data.role) ? data.role : 'viewer',
    joinedAt: typeof data.joinedAt === 'string' ? data.joinedAt : new Date().toISOString(),
  };
}

function parseInvite(id: string, data: Record<string, unknown>): TeamInvite {
  return {
    id,
    teamId: typeof data.teamId === 'string' ? data.teamId : '',
    email: typeof data.email === 'string' ? data.email : '',
    role: isValidTeamRole(data.role) && data.role !== 'owner' ? data.role : 'viewer',
    invitedByUid: typeof data.invitedByUid === 'string' ? data.invitedByUid : '',
    invitedByEmail: typeof data.invitedByEmail === 'string' ? data.invitedByEmail : '',
    status:
      data.status === 'accepted' || data.status === 'revoked' ? data.status : 'pending',
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
  };
}

function parseSharedProject(id: string, data: Record<string, unknown>): TeamSharedProject {
  return {
    id,
    projectId: typeof data.projectId === 'string' ? data.projectId : id,
    name: typeof data.name === 'string' ? data.name : 'Shared Design',
    formatLabel: typeof data.formatLabel === 'string' ? data.formatLabel : 'Custom',
    width: typeof data.width === 'number' ? data.width : 1080,
    height: typeof data.height === 'number' ? data.height : 1080,
    thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : undefined,
    sharedByUid: typeof data.sharedByUid === 'string' ? data.sharedByUid : '',
    sharedByEmail: typeof data.sharedByEmail === 'string' ? data.sharedByEmail : '',
    sharedAt: typeof data.sharedAt === 'string' ? data.sharedAt : new Date().toISOString(),
  };
}

/* ---------- Core RBAC Operations ---------- */

async function requireTeamMembership(
  teamId: string,
  user: VerifiedAuthUser
): Promise<{ teamData: Record<string, unknown>; member: TeamMember }> {
  const cleanTeamId = sanitizeId(teamId);
  if (!cleanTeamId) {
    throw new TeamServiceError(400, 'INVALID_TEAM_ID', 'Invalid team workspace ID.');
  }

  const memberDoc = await fsGetDoc(`teams/${cleanTeamId}/members/${user.uid}`, user);
  if (!memberDoc.exists || !memberDoc.data) {
    throw new TeamServiceError(
      403,
      'TEAM_ACCESS_DENIED',
      'You are not a member of this team workspace. Access via URL alone is denied.'
    );
  }

  const teamDoc = await fsGetDoc(`teams/${cleanTeamId}`, user);
  if (!teamDoc.exists || !teamDoc.data) {
    throw new TeamServiceError(404, 'TEAM_NOT_FOUND', 'Team workspace not found.');
  }

  return {
    teamData: teamDoc.data,
    member: parseMember(user.uid, memberDoc.data),
  };
}

export async function listUserTeams(user: VerifiedAuthUser): Promise<
  Array<{
    id: string;
    name: string;
    description: string;
    ownerUid: string;
    currentUserRole: TeamRole;
    createdAt: string;
    updatedAt: string;
  }>
> {
  const membershipDocs = await fsListCollection(`users/${user.uid}/teamMemberships`, user);
  const results: Array<{
    id: string;
    name: string;
    description: string;
    ownerUid: string;
    currentUserRole: TeamRole;
    createdAt: string;
    updatedAt: string;
  }> = [];

  for (const m of membershipDocs) {
    const teamId = typeof m.data.teamId === 'string' ? m.data.teamId : m.id;
    try {
      const { teamData, member } = await requireTeamMembership(teamId, user);
      results.push({
        id: teamId,
        name: typeof teamData.name === 'string' ? teamData.name : 'Team Workspace',
        description: typeof teamData.description === 'string' ? teamData.description : '',
        ownerUid: typeof teamData.ownerUid === 'string' ? teamData.ownerUid : '',
        currentUserRole: member.role,
        createdAt: typeof teamData.createdAt === 'string' ? teamData.createdAt : new Date().toISOString(),
        updatedAt: typeof teamData.updatedAt === 'string' ? teamData.updatedAt : new Date().toISOString(),
      });
    } catch {
      // Skip stale or revoked memberships cleanly
    }
  }

  return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createTeamWorkspace(
  user: VerifiedAuthUser,
  input: { name: string; description?: string; displayName?: string }
): Promise<TeamWorkspace> {
  const name = (input.name || '').trim().slice(0, 80);
  if (name.length < 2) {
    throw new TeamServiceError(400, 'INVALID_NAME', 'Team workspace name must be at least 2 characters.');
  }
  const description = (input.description || '').trim().slice(0, 240);
  const now = new Date().toISOString();
  const teamId = `team_${crypto.randomBytes(8).toString('hex')}`;
  const displayName =
    (input.displayName || '').trim().slice(0, 80) ||
    (user.email ? user.email.split('@')[0] : 'Workspace Owner');

  // Create team root doc first
  await fsSetDoc(
    `teams/${teamId}`,
    {
      id: teamId,
      name,
      description,
      ownerUid: user.uid,
      createdAt: now,
      updatedAt: now,
    },
    user
  );

  const ownerMember: TeamMember = {
    uid: user.uid,
    email: normalizeEmail(user.email),
    displayName,
    role: 'owner',
    joinedAt: now,
  };

  await fsSetDoc(`teams/${teamId}/members/${user.uid}`, { ...ownerMember }, user);
  await fsSetDoc(
    `users/${user.uid}/teamMemberships/${teamId}`,
    {
      teamId,
      role: 'owner',
      joinedAt: now,
    },
    user
  );

  return {
    id: teamId,
    name,
    description,
    ownerUid: user.uid,
    currentUserRole: 'owner',
    members: [ownerMember],
    invites: [],
    sharedProjects: [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function getTeamWorkspaceDetails(
  teamId: string,
  user: VerifiedAuthUser
): Promise<TeamWorkspace> {
  const { teamData, member } = await requireTeamMembership(teamId, user);
  const cleanTeamId = sanitizeId(teamId);

  const [memberDocs, projectDocs, inviteDocs] = await Promise.all([
    fsListCollection(`teams/${cleanTeamId}/members`, user),
    fsListCollection(`teams/${cleanTeamId}/projects`, user),
    canManageMembers(member.role)
      ? fsListCollection(`teams/${cleanTeamId}/invites`, user)
      : Promise.resolve([]),
  ]);

  return {
    id: cleanTeamId,
    name: typeof teamData.name === 'string' ? teamData.name : 'Team Workspace',
    description: typeof teamData.description === 'string' ? teamData.description : '',
    ownerUid: typeof teamData.ownerUid === 'string' ? teamData.ownerUid : '',
    currentUserRole: member.role,
    members: memberDocs.map((d) => parseMember(d.id, d.data)),
    invites: inviteDocs
      .map((d) => parseInvite(d.id, d.data))
      .filter((inv) => inv.status === 'pending'),
    sharedProjects: projectDocs
      .map((d) => parseSharedProject(d.id, d.data))
      .sort((a, b) => b.sharedAt.localeCompare(a.sharedAt)),
    createdAt: typeof teamData.createdAt === 'string' ? teamData.createdAt : new Date().toISOString(),
    updatedAt: typeof teamData.updatedAt === 'string' ? teamData.updatedAt : new Date().toISOString(),
  };
}

export async function createTeamInvite(
  teamId: string,
  user: VerifiedAuthUser,
  input: { email: string; role: TeamRole },
  appOrigin: string
): Promise<{
  invite: TeamInvite;
  inviteUrl: string;
  emailDeliveryConfigured: boolean;
  notice: string;
}> {
  const { member } = await requireTeamMembership(teamId, user);
  if (!canManageMembers(member.role)) {
    throw new TeamServiceError(
      403,
      'ROLE_FORBIDDEN',
      'Only workspace owners and admins can invite new team members.'
    );
  }

  const email = normalizeEmail(input.email || '');
  if (!isValidEmail(email)) {
    throw new TeamServiceError(400, 'INVALID_EMAIL', 'Please enter a valid teammate email address.');
  }

  if (!INVITABLE_ROLES.includes(input.role)) {
    throw new TeamServiceError(
      400,
      'INVALID_ROLE',
      'Invited role must be admin, editor, or viewer.'
    );
  }

  const cleanTeamId = sanitizeId(teamId);
  const inviteId = `inv_${crypto.randomBytes(10).toString('hex')}`;
  const now = new Date().toISOString();

  const invite: TeamInvite = {
    id: inviteId,
    teamId: cleanTeamId,
    email,
    role: input.role as Exclude<TeamRole, 'owner'>,
    invitedByUid: user.uid,
    invitedByEmail: normalizeEmail(user.email),
    status: 'pending',
    createdAt: now,
  };

  await fsSetDoc(`teams/${cleanTeamId}/invites/${inviteId}`, { ...invite }, user);

  const safeOrigin = appOrigin.replace(/\/+$/, '');
  const inviteUrl = `${safeOrigin}/teams?team=${encodeURIComponent(cleanTeamId)}&invite=${encodeURIComponent(inviteId)}`;

  return {
    invite,
    inviteUrl,
    emailDeliveryConfigured: false,
    notice:
      'Invite created and verified in the database. Outbound email delivery is not configured (requires an SMTP or transactional email service such as Resend or SendGrid). Share the invite link directly with your teammate so they can sign in with that exact email and accept.',
  };
}

export async function acceptTeamInvite(
  teamId: string,
  inviteId: string,
  user: VerifiedAuthUser,
  displayName?: string
): Promise<{ teamId: string; role: TeamRole }> {
  const cleanTeamId = sanitizeId(teamId);
  const cleanInviteId = sanitizeId(inviteId);
  if (!cleanTeamId || !cleanInviteId) {
    throw new TeamServiceError(400, 'INVALID_INVITE', 'Invalid team or invite identifier.');
  }
  if (!user.email) {
    throw new TeamServiceError(
      403,
      'EMAIL_REQUIRED',
      'Your signed-in account must have an email address matching the invite.'
    );
  }

  const inviteDoc = await fsGetDoc(`teams/${cleanTeamId}/invites/${cleanInviteId}`, user);
  if (!inviteDoc.exists || !inviteDoc.data) {
    throw new TeamServiceError(404, 'INVITE_NOT_FOUND', 'Invite not found or no longer accessible.');
  }

  const invite = parseInvite(cleanInviteId, inviteDoc.data);
  if (invite.status !== 'pending') {
    throw new TeamServiceError(409, 'INVITE_CONSUMED', 'This invite has already been used or revoked.');
  }

  if (normalizeEmail(user.email) !== normalizeEmail(invite.email)) {
    throw new TeamServiceError(
      403,
      'INVITE_EMAIL_MISMATCH',
      `This invite was issued for ${invite.email}. Sign in with that exact email address to join.`
    );
  }

  const now = new Date().toISOString();
  const safeName =
    (displayName || '').trim().slice(0, 80) || user.email.split('@')[0] || 'Team Member';

  await fsSetDoc(
    `teams/${cleanTeamId}/members/${user.uid}`,
    {
      uid: user.uid,
      email: normalizeEmail(user.email),
      displayName: safeName,
      role: invite.role,
      inviteId: cleanInviteId,
      joinedAt: now,
    },
    user
  );

  await fsSetDoc(
    `users/${user.uid}/teamMemberships/${cleanTeamId}`,
    {
      teamId: cleanTeamId,
      role: invite.role,
      joinedAt: now,
    },
    user
  );

  await fsSetDoc(
    `teams/${cleanTeamId}/invites/${cleanInviteId}`,
    {
      status: 'accepted',
      acceptedByUid: user.uid,
      acceptedAt: now,
    },
    user
  );

  return { teamId: cleanTeamId, role: invite.role };
}

export async function updateTeamMemberRole(
  teamId: string,
  targetUid: string,
  newRole: TeamRole,
  user: VerifiedAuthUser
): Promise<TeamMember> {
  const { member: actor } = await requireTeamMembership(teamId, user);
  const cleanTeamId = sanitizeId(teamId);
  const cleanTargetUid = sanitizeId(targetUid);

  const targetDoc = await fsGetDoc(`teams/${cleanTeamId}/members/${cleanTargetUid}`, user);
  if (!targetDoc.exists || !targetDoc.data) {
    throw new TeamServiceError(404, 'MEMBER_NOT_FOUND', 'Team member not found.');
  }

  const target = parseMember(cleanTargetUid, targetDoc.data);
  if (!canChangeRole(actor.role, target.role, newRole)) {
    throw new TeamServiceError(
      403,
      'ROLE_CHANGE_FORBIDDEN',
      'Your role does not have permission to assign that role.'
    );
  }

  const updated: TeamMember = { ...target, role: newRole };
  await fsSetDoc(`teams/${cleanTeamId}/members/${cleanTargetUid}`, { role: newRole }, user);
  return updated;
}

export async function removeTeamMember(
  teamId: string,
  targetUid: string,
  user: VerifiedAuthUser
): Promise<void> {
  const { member: actor } = await requireTeamMembership(teamId, user);
  const cleanTeamId = sanitizeId(teamId);
  const cleanTargetUid = sanitizeId(targetUid);

  const targetDoc = await fsGetDoc(`teams/${cleanTeamId}/members/${cleanTargetUid}`, user);
  if (!targetDoc.exists || !targetDoc.data) {
    throw new TeamServiceError(404, 'MEMBER_NOT_FOUND', 'Team member not found.');
  }

  const target = parseMember(cleanTargetUid, targetDoc.data);
  if (!canRemoveMember(actor.role, actor.uid, target.uid, target.role)) {
    throw new TeamServiceError(
      403,
      'REMOVE_FORBIDDEN',
      'You do not have permission to remove this team member.'
    );
  }

  await fsDeleteDoc(`teams/${cleanTeamId}/members/${cleanTargetUid}`, user);
  if (cleanTargetUid === user.uid) {
    await fsDeleteDoc(`users/${user.uid}/teamMemberships/${cleanTeamId}`, user);
  }
}

export async function shareProjectWithTeam(
  teamId: string,
  user: VerifiedAuthUser,
  input: {
    projectId: string;
    name: string;
    formatLabel?: string;
    width?: number;
    height?: number;
    thumbnail?: string;
  }
): Promise<TeamSharedProject> {
  const { member } = await requireTeamMembership(teamId, user);
  if (!canEditTeamProjects(member.role)) {
    throw new TeamServiceError(
      403,
      'VIEWER_READ_ONLY',
      'Viewers have read-only access and cannot share or modify team designs.'
    );
  }

  const cleanTeamId = sanitizeId(teamId);
  const cleanProjectId = sanitizeId(input.projectId || '');
  if (!cleanProjectId) {
    throw new TeamServiceError(400, 'INVALID_PROJECT', 'A valid PIXORA project ID is required.');
  }

  const name = (input.name || '').trim().slice(0, 120) || 'Shared Design';
  const formatLabel = (input.formatLabel || 'Custom').trim().slice(0, 60);
  const width = Number.isFinite(input.width) ? Math.max(100, Math.min(8000, Math.round(Number(input.width)))) : 1080;
  const height = Number.isFinite(input.height) ? Math.max(100, Math.min(8000, Math.round(Number(input.height)))) : 1080;
  const thumbnail =
    typeof input.thumbnail === 'string' && input.thumbnail.length <= 450_000
      ? input.thumbnail
      : undefined;

  const now = new Date().toISOString();
  const shared: TeamSharedProject = {
    id: cleanProjectId,
    projectId: cleanProjectId,
    name,
    formatLabel,
    width,
    height,
    thumbnail,
    sharedByUid: user.uid,
    sharedByEmail: normalizeEmail(user.email),
    sharedAt: now,
  };

  await fsSetDoc(`teams/${cleanTeamId}/projects/${cleanProjectId}`, { ...shared }, user);
  return shared;
}

export async function removeSharedProjectFromTeam(
  teamId: string,
  projectId: string,
  user: VerifiedAuthUser
): Promise<void> {
  const { member } = await requireTeamMembership(teamId, user);
  if (!canEditTeamProjects(member.role)) {
    throw new TeamServiceError(
      403,
      'VIEWER_READ_ONLY',
      'Viewers have read-only access and cannot remove team designs.'
    );
  }
  const cleanTeamId = sanitizeId(teamId);
  const cleanProjectId = sanitizeId(projectId);
  if (!cleanProjectId) {
    throw new TeamServiceError(400, 'INVALID_PROJECT', 'Invalid shared project ID.');
  }
  await fsDeleteDoc(`teams/${cleanTeamId}/projects/${cleanProjectId}`, user);
}

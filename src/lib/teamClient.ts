import { getAuthHeaders } from './firebase';
import type {
  TeamInvite,
  TeamMember,
  TeamRole,
  TeamSharedProject,
  TeamWorkspace,
} from '../types/workspace';

export interface TeamSummary {
  id: string;
  name: string;
  description: string;
  ownerUid: string;
  currentUserRole: TeamRole;
  createdAt: string;
  updatedAt: string;
}

export class TeamClientError extends Error {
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

async function teamFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(init?.headers || {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    details?: Record<string, unknown>;
  } & T;

  if (!res.ok) {
    throw new TeamClientError(
      res.status,
      data.code || 'TEAM_API_ERROR',
      data.error || `Request failed (${res.status})`,
      data.details
    );
  }
  return data as T;
}

export async function listTeamsApi(): Promise<TeamSummary[]> {
  const data = await teamFetch<{ teams: TeamSummary[] }>('/api/teams');
  return data.teams || [];
}

export async function createTeamApi(payload: {
  name: string;
  description?: string;
  displayName?: string;
}): Promise<TeamWorkspace> {
  const data = await teamFetch<{ team: TeamWorkspace }>('/api/teams', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.team;
}

export async function getTeamDetailsApi(teamId: string): Promise<TeamWorkspace> {
  const data = await teamFetch<{ team: TeamWorkspace }>(
    `/api/teams/${encodeURIComponent(teamId)}`
  );
  return data.team;
}

export async function createTeamInviteApi(
  teamId: string,
  payload: { email: string; role: Exclude<TeamRole, 'owner'> }
): Promise<{
  invite: TeamInvite;
  inviteUrl: string;
  emailDeliveryConfigured: boolean;
  notice: string;
}> {
  return teamFetch(`/api/teams/${encodeURIComponent(teamId)}/invites`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function acceptTeamInviteApi(
  teamId: string,
  inviteId: string,
  displayName?: string
): Promise<{ teamId: string; role: TeamRole }> {
  return teamFetch(
    `/api/teams/${encodeURIComponent(teamId)}/invites/${encodeURIComponent(inviteId)}/accept`,
    {
      method: 'POST',
      body: JSON.stringify({ displayName }),
    }
  );
}

export async function updateTeamMemberRoleApi(
  teamId: string,
  memberUid: string,
  role: Exclude<TeamRole, 'owner'>
): Promise<TeamMember> {
  const data = await teamFetch<{ member: TeamMember }>(
    `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberUid)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }
  );
  return data.member;
}

export async function removeTeamMemberApi(teamId: string, memberUid: string): Promise<void> {
  await teamFetch<{ ok: boolean }>(
    `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberUid)}`,
    { method: 'DELETE' }
  );
}

export async function shareProjectToTeamApi(
  teamId: string,
  payload: {
    projectId: string;
    name: string;
    formatLabel: string;
    width: number;
    height: number;
    thumbnail?: string;
  }
): Promise<TeamSharedProject> {
  const data = await teamFetch<{ project: TeamSharedProject }>(
    `/api/teams/${encodeURIComponent(teamId)}/projects`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.project;
}

export async function removeSharedProjectApi(teamId: string, projectId: string): Promise<void> {
  await teamFetch<{ ok: boolean }>(
    `/api/teams/${encodeURIComponent(teamId)}/projects/${encodeURIComponent(projectId)}`,
    { method: 'DELETE' }
  );
}

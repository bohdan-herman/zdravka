import {
  CampDto,
  CampListResponse,
  InviteDto,
  MemberDto,
  MemberListResponse,
  ParentDocumentResponse,
  ParentLinkDto,
  ProfileDto,
  PublishReportsResponse,
  RedeemInviteResponse,
  type CreateCampRequest,
  type MemberRole,
  type RegisterDeviceRequest,
  type StaffDocumentRequest,
  type UpdateMemberRequest,
} from '@zdravka/contracts';
import { request, requestJson } from './client';

/** Typed calls to the staff API (docs/02-architecture.md § 9); every answer is parsed. */
export const staffApi = {
  updateProfile: (displayName: string) =>
    requestJson('/api/v1/me/profile', ProfileDto, { method: 'PUT', body: { displayName } }),
  /** US-23: a fresh fictional camp with this account as its medic. */
  createDemoCamp: () => requestJson('/api/v1/demo/camps', CampDto, { method: 'POST', body: {} }),
  createCamp: (input: CreateCampRequest) =>
    requestJson('/api/v1/camps', CampDto, { method: 'POST', body: input }),
  listCamps: () => requestJson('/api/v1/camps', CampListResponse),
  getCamp: (campId: string) => requestJson(`/api/v1/camps/${campId}`, CampDto),
  listMembers: (campId: string) => requestJson(`/api/v1/camps/${campId}/members`, MemberListResponse),
  updateMember: async (campId: string, memberId: string, patch: UpdateMemberRequest) => {
    const response = await request(`/api/v1/camps/${campId}/members/${memberId}`, {
      method: 'PATCH',
      body: patch,
    });
    return response.status === 204 ? null : MemberDto.parse(await response.json());
  },
  createInvite: (campId: string, role: MemberRole) =>
    requestJson(`/api/v1/camps/${campId}/invites`, InviteDto, { method: 'POST', body: { role } }),
  revokeInvite: async (campId: string, inviteId: string) => {
    await request(`/api/v1/camps/${campId}/invites/${inviteId}/revoke`, { method: 'POST', body: {} });
  },
  createParentLink: (campId: string, childId: string) =>
    requestJson(`/api/v1/camps/${campId}/parent-links`, ParentLinkDto, { method: 'POST', body: { childId } }),
  revokeParentLink: async (campId: string, linkId: string) => {
    await request(`/api/v1/camps/${campId}/parent-links/${linkId}/revoke`, { method: 'POST', body: {} });
  },
  registerDevice: async (deviceId: string, input: RegisterDeviceRequest) => {
    await request(`/api/v1/me/devices/${deviceId}`, { method: 'PUT', body: input });
  },
  announceDocument: (campId: string, input: StaffDocumentRequest) =>
    requestJson(`/api/v1/camps/${campId}/documents`, ParentDocumentResponse, { method: 'POST', body: input }),
  publishReports: (campId: string) =>
    requestJson(`/api/v1/camps/${campId}/reports/publish`, PublishReportsResponse, {
      method: 'POST',
      body: {},
    }),
  redeemInvite: (token: string, demoOnly: boolean) =>
    requestJson('/api/v1/invites/redeem', RedeemInviteResponse, {
      method: 'POST',
      body: { token, demoOnly },
    }),
  signOut: async () => {
    await request('/api/auth/sign-out', { method: 'POST', body: {} });
  },
  deleteAccount: async () => {
    await request('/api/auth/delete-user', { method: 'POST', body: {} });
  },
};

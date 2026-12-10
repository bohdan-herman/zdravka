import {
  CreateCampRequest,
  CreateInviteRequest,
  CreateParentLinkRequest,
  StaffDocumentRequest,
  UpdateMemberRequest,
  Uuid,
  type CampListResponse,
  type MemberListResponse,
} from '@zdravka/contracts';
import { z } from 'zod';
import { asMember, staffRouter } from '../http/authenticate.ts';
import { clientNetworkHash } from '../http/network.ts';
import { parseJson, parseValue } from '../http/parse.ts';
import { createCamp, getCamp, listCamps } from '../server/camps/camps.ts';
import { createInvite, revokeInvite } from '../server/camps/invites.ts';
import { listMembers, updateMember } from '../server/camps/members.ts';
import { announceStaffDocument } from '../server/files/staff-documents.ts';
import { createParentLink, revokeParentLink } from '../server/parents/links.ts';
import { publishReports } from '../server/reports/reports.ts';

const CampParams = z.object({ campId: Uuid });
const MemberParams = CampParams.extend({ memberId: Uuid });
const InviteParams = CampParams.extend({ inviteId: Uuid });
const LinkParams = CampParams.extend({ linkId: Uuid });

export const campsRoutes = staffRouter()
  .get('/', async (c) => {
    const body: CampListResponse = { camps: await asMember(c, (tx) => listCamps(tx, c.get('auth'))) };
    return c.json(body);
  })
  .post('/', async (c) => {
    const input = await parseJson(c, CreateCampRequest);
    const requester = await clientNetworkHash(c);
    return c.json(await asMember(c, (tx) => createCamp(tx, c.get('auth'), input, requester)), 201);
  })
  .get('/:campId', async (c) => {
    const { campId } = parseValue(CampParams, c.req.param());
    return c.json(await asMember(c, (tx) => getCamp(tx, c.get('auth'), campId)));
  })
  .get('/:campId/members', async (c) => {
    const { campId } = parseValue(CampParams, c.req.param());
    const body: MemberListResponse = {
      members: await asMember(c, (tx) => listMembers(tx, c.get('auth'), campId)),
    };
    return c.json(body);
  })
  .patch('/:campId/members/:memberId', async (c) => {
    const { campId, memberId } = parseValue(MemberParams, c.req.param());
    const patch = await parseJson(c, UpdateMemberRequest);
    const member = await asMember(c, (tx) => updateMember(tx, c.get('auth'), campId, memberId, patch));
    return member ? c.json(member) : c.body(null, 204);
  })
  .post('/:campId/invites', async (c) => {
    const { campId } = parseValue(CampParams, c.req.param());
    const input = await parseJson(c, CreateInviteRequest);
    return c.json(await asMember(c, (tx) => createInvite(tx, c.get('auth'), campId, input)), 201);
  })
  .post('/:campId/invites/:inviteId/revoke', async (c) => {
    const { campId, inviteId } = parseValue(InviteParams, c.req.param());
    await asMember(c, (tx) => revokeInvite(tx, c.get('auth'), campId, inviteId));
    return c.body(null, 204);
  })
  // M5.1 — parent links, medic only (`parentLinks.manage`).
  .post('/:campId/parent-links', async (c) => {
    const { campId } = parseValue(CampParams, c.req.param());
    const input = await parseJson(c, CreateParentLinkRequest);
    const baseUrl = c.get('config').PUBLIC_BASE_URL;
    return c.json(
      await asMember(c, (tx) => createParentLink(tx, c.get('auth'), campId, input, baseUrl)),
      201,
    );
  })
  .post('/:campId/parent-links/:linkId/revoke', async (c) => {
    const { campId, linkId } = parseValue(LinkParams, c.req.param());
    await asMember(c, (tx) => revokeParentLink(tx, c.get('auth'), campId, linkId));
    return c.body(null, 204);
  })
  // M6.2 — a medic's document photo, announced before its bytes (PUT /files/{id}).
  .post('/:campId/documents', async (c) => {
    const { campId } = parseValue(CampParams, c.req.param());
    const input = await parseJson(c, StaffDocumentRequest);
    return c.json(await asMember(c, (tx) => announceStaffDocument(tx, c.get('auth'), campId, input)), 201);
  })
  // M6.4 — publish every family's report (US-19).
  .post('/:campId/reports/publish', async (c) => {
    const { campId } = parseValue(CampParams, c.req.param());
    return c.json(await asMember(c, (tx) => publishReports(tx, c.get('auth'), campId)));
  });

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AdminRole, ErrorCode, PermissionCode, RoleCode, ViewerContext, WorkspaceType } from '@kaido/shared';
import { ERROR_CODES, hasPerm } from '@kaido/shared';
import { verifyJwt } from '../crypto/envelope.js';
import { store } from '../db/store.js';

declare module 'fastify' {
  interface FastifyRequest {
    viewer?: ViewerContext;
    requestId: string;
  }
}

export function sendError(
  reply: FastifyReply,
  req: FastifyRequest,
  code: ErrorCode,
  message?: string,
  details?: Record<string, unknown>
) {
  const def = ERROR_CODES[code];
  return reply.status(def.http).send({
    code,
    message: message ?? def.defaultMessage,
    requestId: req.requestId || 'req_unknown',
    ...(details ? { details } : {}),
  });
}

export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendError(reply, req, 'AUTH_REQUIRED');
  }
  const token = authHeader.slice(7).trim();
  const res = verifyJwt(token);
  if (!res.ok) {
    return sendError(reply, req, res.expired ? 'AUTH_TOKEN_EXPIRED' : 'AUTH_REQUIRED');
  }
  const p = res.payload;
  const user = store.state.users.find((u) => u.id === p.sub);
  if (!user || user.status === 'DELETED') {
    return sendError(reply, req, 'AUTH_REQUIRED');
  }
  if (user.permVersion !== p.pv) {
    return sendError(reply, req, 'AUTH_PERM_CHANGED');
  }
  const session = store.state.sessions.find((s) => s.id === p.sid);
  if (!session || session.revokedAt) {
    return sendError(reply, req, 'AUTH_REQUIRED');
  }
  if (p.org) {
    const member = store.state.members.find((m) => m.orgId === p.org && m.userId === user.id);
    if (!member || member.status !== 'ACTIVE') {
      return sendError(reply, req, 'AUTH_PERM_CHANGED');
    }
  }
  session.lastActiveAt = new Date().toISOString();
  req.viewer = {
    userId: p.sub,
    sessionId: p.sid,
    ws: p.ws,
    orgId: p.org,
    roles: p.roles as RoleCode[],
    permVersion: p.pv,
    isQaActor: p.qa,
  };
}

export function requireWs(ws: WorkspaceType) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.viewer) return sendError(reply, req, 'AUTH_REQUIRED');
    if (req.viewer.ws !== ws) {
      return sendError(reply, req, 'WS_MISMATCH', `当前处于非${ws === 'bidder' ? '投标' : ws === 'agency' ? '招采' : '评审'}工作台，无权访问`);
    }
  };
}

export function requirePerm(perm: PermissionCode) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.viewer) return sendError(reply, req, 'AUTH_REQUIRED');
    if (!hasPerm(req.viewer.roles, perm)) {
      return sendError(reply, req, 'FORBIDDEN');
    }
  };
}

export function requireAdminRole(role: AdminRole) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.viewer) return sendError(reply, req, 'AUTH_REQUIRED');
    if (!req.viewer.roles.includes(role)) {
      return sendError(reply, req, 'FORBIDDEN', `需要平台三员角色 ${role} 权限`);
    }
  };
}

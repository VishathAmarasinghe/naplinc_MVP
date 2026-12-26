import type { RequestHandler } from 'express';
import type { WorkspaceMemberRole } from '@prisma/client';
import type { WorkspaceAction } from './permissions';
import { workspacesService } from './workspaces.service';

declare global {
  namespace Express {
    interface Request {
      /** Set by `requireAction`. */
      workspaceRole?: WorkspaceMemberRole;
    }
  }
}

/** Refuses the request before uploads or AI calls start. Needs `authenticate` before it. */
export function requireAction(action: WorkspaceAction): RequestHandler {
  return async (req, res, next) => {
    try {
      const userId = (req as any).user.id as string;
      const { member } = await workspacesService.assertCan(userId, req.params.workspaceId, action);
      req.workspaceRole = member.role;
      next();
    } catch (error) {
      if (error instanceof Error && error.message === 'Forbidden') {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      next(error);
    }
  };
}

import type { Request, Response } from 'express';
import { publicUrlForWorkspaceImageFile } from '../../shared/uploads/workspaceImageUpload';
import { workspacesService } from './workspaces.service';

function errStatus(msg: string): number {
  if (msg === 'Forbidden') return 403;
  if (msg.includes('not found') || msg.includes('Not found')) return 404;
  if (msg.includes('Invalid') || msg.includes('already') || msg.includes('must keep')) return 400;
  return 400;
}

export class WorkspacesController {
  /**
   * Saves the image under `uploads/workspaces/` on the server and returns a public URL to store on the workspace.
   */
  async uploadWorkspaceImage(req: Request, res: Response) {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'Image file is required (multipart field name: image).' });
      }
      const imageUrl = publicUrlForWorkspaceImageFile(file.filename);
      res.status(201).json({ imageUrl });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  }

  async list(req: any, res: Response) {
    try {
      const workspaces = await workspacesService.listWorkspaces(req.user.id);
      res.json({ workspaces });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  }

  async setActive(req: any, res: Response) {
    try {
      const { workspaceId } = req.body ?? {};
      if (!workspaceId || typeof workspaceId !== 'string') {
        return res.status(400).json({ error: 'workspaceId is required' });
      }
      const user = await workspacesService.setActiveWorkspace(req.user.id, workspaceId);
      res.json({ user });
    } catch (e: any) {
      res.status(errStatus(e.message)).json({ error: e.message });
    }
  }

  async acceptInvite(req: any, res: Response) {
    try {
      const { token } = req.body ?? {};
      if (!token || typeof token !== 'string') {
        return res.status(400).json({ error: 'token is required' });
      }
      await workspacesService.acceptInviteToken(req.user.id, token);
      const user = await workspacesService.getMePayload(req.user.id);
      res.json({ user });
    } catch (e: any) {
      res.status(errStatus(e.message)).json({ error: e.message });
    }
  }

  async create(req: any, res: Response) {
    try {
      const { name, imageUrl } = req.body ?? {};
      if (!name || typeof name !== 'string') {
        return res.status(400).json({ error: 'name is required' });
      }
      await workspacesService.createWorkspace(req.user.id, name, imageUrl ?? null);
      const user = await workspacesService.getMePayload(req.user.id);
      res.status(201).json({ user });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  }

  async update(req: any, res: Response) {
    try {
      const { workspaceId } = req.params;
      const { name, imageUrl } = req.body ?? {};
      await workspacesService.updateWorkspace(req.user.id, workspaceId, { name, imageUrl });
      const user = await workspacesService.getMePayload(req.user.id);
      res.json({ user });
    } catch (e: any) {
      res.status(errStatus(e.message)).json({ error: e.message });
    }
  }

  async remove(req: any, res: Response) {
    try {
      const { workspaceId } = req.params;
      await workspacesService.deleteWorkspace(req.user.id, workspaceId);
      const user = await workspacesService.getMePayload(req.user.id);
      res.json({ user });
    } catch (e: any) {
      res.status(errStatus(e.message)).json({ error: e.message });
    }
  }

  async members(req: any, res: Response) {
    try {
      const { workspaceId } = req.params;
      await workspacesService.assertWorkspaceAccess(req.user.id, workspaceId);
      const members = await workspacesService.listMembers(workspaceId);
      res.json({ members });
    } catch (e: any) {
      res.status(errStatus(e.message)).json({ error: e.message });
    }
  }

  async invite(req: any, res: Response) {
    try {
      const { workspaceId } = req.params;
      const { email, role } = req.body ?? {};
      if (!email || typeof email !== 'string') {
        return res.status(400).json({ error: 'email is required' });
      }
      if (!role || typeof role !== 'string') {
        return res.status(400).json({ error: 'role is required' });
      }
      await workspacesService.createInvite(req.user.id, workspaceId, email, role);
      const members = await workspacesService.listMembers(workspaceId);
      res.status(201).json({ members });
    } catch (e: any) {
      res.status(errStatus(e.message)).json({ error: e.message });
    }
  }

  async patchMember(req: any, res: Response) {
    try {
      const { workspaceId, memberId } = req.params;
      const { role } = req.body ?? {};
      if (!role || typeof role !== 'string') {
        return res.status(400).json({ error: 'role is required' });
      }
      await workspacesService.updateMemberOrInviteRole(req.user.id, workspaceId, memberId, role);
      const members = await workspacesService.listMembers(workspaceId);
      res.json({ members });
    } catch (e: any) {
      res.status(errStatus(e.message)).json({ error: e.message });
    }
  }

  async deactivateMember(req: any, res: Response) {
    try {
      const { workspaceId, memberId } = req.params;
      await workspacesService.deactivateRow(req.user.id, workspaceId, memberId);
      const members = await workspacesService.listMembers(workspaceId);
      res.json({ members });
    } catch (e: any) {
      res.status(errStatus(e.message)).json({ error: e.message });
    }
  }
}

export const workspacesController = new WorkspacesController();

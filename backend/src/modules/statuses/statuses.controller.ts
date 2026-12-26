import { handle } from '../../shared/http/httpError';
import { statusesService } from './statuses.service';
import {
  addStatusSchema,
  changeStatusSchema,
  deleteStatusSchema,
  orderStatusesSchema,
} from './statuses.validation';

export const statusesController = {
  list: handle(async (req, res) => {
    res.json({ statuses: await statusesService.list(req.params.workspaceId) });
  }),

  add: handle(async (req, res) => {
    const input = addStatusSchema.parse(req.body);
    res.status(201).json({ statuses: await statusesService.add(req.params.workspaceId, input) });
  }),

  update: handle(async (req, res) => {
    const { workspaceId, statusId } = req.params;
    const input = changeStatusSchema.parse(req.body);
    res.json({ statuses: await statusesService.update(workspaceId, statusId, input) });
  }),

  order: handle(async (req, res) => {
    const input = orderStatusesSchema.parse(req.body);
    res.json({ statuses: await statusesService.order(req.params.workspaceId, input) });
  }),

  remove: handle(async (req, res) => {
    const { workspaceId, statusId } = req.params;
    const { moveTo } = deleteStatusSchema.parse(req.query);
    const actorId = (req as any).user.id as string;
    res.json({ statuses: await statusesService.remove(actorId, workspaceId, statusId, moveTo) });
  }),
};

import { type Request, type Response } from 'express';

import { fontCombosService } from './fontCombos.service';

export class FontCombosController {
  list = async (req: Request, res: Response) => {
    try {
      const category =
        typeof req.query.category === 'string' ? req.query.category : 'all';
      const result = await fontCombosService.list(category);
      res.json(result);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const id = req.params.comboId;
      if (!id || Array.isArray(id)) {
        res.status(400).json({ error: 'Invalid combo id' });
        return;
      }
      const combo = await fontCombosService.getById(id);
      if (!combo) {
        res.status(404).json({ error: 'Font combo not found' });
        return;
      }
      res.json(combo);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  private handleError(res: Response, error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: message });
  }
}

export const fontCombosController = new FontCombosController();

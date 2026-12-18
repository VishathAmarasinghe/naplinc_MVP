import { type Request, type Response } from 'express';

import { colorPalettesService } from './colorPalettes.service';

export class ColorPalettesController {
  list = async (_req: Request, res: Response) => {
    try {
      const result = await colorPalettesService.listGrouped();
      res.json(result);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const paletteId = req.params.paletteId;
      if (!paletteId || Array.isArray(paletteId)) {
        res.status(400).json({ error: 'Invalid palette id' });
        return;
      }
      const palette = await colorPalettesService.getById(paletteId);
      if (!palette) {
        res.status(404).json({ error: 'Palette not found' });
        return;
      }
      res.json(palette);
    } catch (error) {
      this.handleError(res, error);
    }
  };

  private handleError(res: Response, error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: message });
  }
}

export const colorPalettesController = new ColorPalettesController();

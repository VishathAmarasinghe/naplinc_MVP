import { Router } from 'express';

import { colorPalettesController } from './colorPalettes.controller';

export const colorPalettesRoutes = Router();

colorPalettesRoutes.get('/', colorPalettesController.list);
colorPalettesRoutes.get('/:paletteId', colorPalettesController.getById);

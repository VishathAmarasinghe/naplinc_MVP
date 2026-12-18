import { Router } from 'express';

import { fontCombosController } from './fontCombos.controller';

export const fontCombosRoutes = Router();

fontCombosRoutes.get('/', fontCombosController.list);
fontCombosRoutes.get('/:comboId', fontCombosController.getById);

import { Request, Response } from 'express';
import { usersService } from './users.service';

export class UsersController {
  async list(req: Request, res: Response) {
    try {
      const users = await usersService.getAllUsers();
      res.json(users);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  async create(req: Request, res: Response) {
    try {
      const { email, name } = req.body;
      const user = await usersService.createUser({ email, name });
      res.status(201).json(user);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}

export const usersController = new UsersController();

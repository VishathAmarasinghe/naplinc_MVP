import prisma from '../../shared/database/prisma';

export class UsersService {
  async getAllUsers() {
    return await prisma.user.findMany();
  }

  async createUser(data: { email: string; name?: string }) {
    return await prisma.user.create({
      data,
    });
  }
}

export const usersService = new UsersService();

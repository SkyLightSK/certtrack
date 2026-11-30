import { Router } from 'express';
import { CreateUserSchema, UpdateRoleSchema, type User } from '@certtrack/shared';
import type { AppDeps } from '../app.js';
import { currentUser, requireRole } from '../auth/middleware.js';
import { hashPassword } from '../auth/passwords.js';
import { Prisma } from '../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../http/errors.js';

const publicFields = { id: true, name: true, email: true, role: true } as const;

const isPrismaError = (err: unknown, code: string) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

export function usersRouter({ prisma }: AppDeps) {
  const router = Router();
  const adminsOnly = requireRole('ADMIN');

  router.get('/users', adminsOnly, async (_req, res) => {
    const users: User[] = await prisma.user.findMany({
      select: publicFields,
      orderBy: { name: 'asc' },
    });
    res.json(users);
  });

  router.post('/users', adminsOnly, async (req, res) => {
    const input = CreateUserSchema.parse(req.body);
    try {
      const user = await prisma.user.create({
        data: {
          name: input.name,
          email: input.email.toLowerCase(),
          role: input.role,
          passwordHash: await hashPassword(input.password),
        },
        select: publicFields,
      });
      res.status(201).json(user);
    } catch (err) {
      if (isPrismaError(err, 'P2002')) throw conflict('A user with this email already exists');
      throw err;
    }
  });

  router.patch('/users/:id/role', adminsOnly, async (req, res) => {
    const { role } = UpdateRoleSchema.parse(req.body);
    const userId = req.params.id as string;
    // Stops the last admin from locking everyone out of user management.
    if (userId === currentUser(req).id) throw badRequest("You can't change your own role");

    try {
      const user = await prisma.user.update({
        where: { id: userId },
        data: { role },
        select: publicFields,
      });
      res.json(user);
    } catch (err) {
      if (isPrismaError(err, 'P2025')) throw notFound('User not found');
      throw err;
    }
  });

  return router;
}

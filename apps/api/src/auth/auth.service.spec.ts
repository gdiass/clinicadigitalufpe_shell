import { UserRole } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';

describe('AuthService.completeLogin', () => {
  it('returns the same profile shape as /auth/me, including unknown realm roles', async () => {
    const profile = {
      id: 'user-id',
      name: 'User',
      email: 'user@example.test',
      roleSnapshot: UserRole.USER,
      isActiveLocal: true,
    };
    const prisma = {
      userProfile: {
        findUnique: vi.fn(async () => null),
        upsert: vi.fn(async () => profile),
      },
    } as any;
    const expiresAt = new Date();
    const sessions = { create: vi.fn(async () => ({ token: 'token', expiresAt })) } as any;
    const roles = ['user', 'CLINICA_GESTOR', 'CLINICA_MEDICO_TELESAUDE', 'ROLE_FUTURO'];

    const login = await new AuthService(prisma, sessions).completeLogin({
      subject: 'subject',
      email: 'User@Example.test',
      name: 'User',
      roles,
    });

    expect(login.user).toEqual({
      id: 'user-id',
      name: 'User',
      email: 'user@example.test',
      role: UserRole.USER,
      roles: ['SUPERVISAO'],
      realmRoles: roles,
      permissions: ['TEMPLATE_READ_ALL', 'TEMPLATE_REVIEW', 'PRONTUARIO_READ', 'TEMPLATE_READ_PUBLISHED', 'RECORD_READ'],
    });
  });
});

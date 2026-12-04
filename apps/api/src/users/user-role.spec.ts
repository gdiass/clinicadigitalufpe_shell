import { UserRole } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  fromKeycloakApplicationRoles,
  toKeycloakApplicationRole,
} from './user-role';

describe('user role mapping', () => {
  it.each([
    [UserRole.USER, 'user'],
    [UserRole.ADMIN, 'admin'],
    [UserRole.PROFISSIONAL, 'profissional'],
    [UserRole.RECEPCAO, 'recepcao'],
  ] as const)('maps %s to the Keycloak role %s', (role, keycloakRole) => {
    expect(toKeycloakApplicationRole(role)).toBe(keycloakRole);
    expect(fromKeycloakApplicationRoles([keycloakRole])).toBe(role);
  });

  it('uses the highest-priority application role when multiple roles are assigned', () => {
    expect(fromKeycloakApplicationRoles(['user', 'recepcao', 'profissional', 'admin']))
      .toBe(UserRole.ADMIN);
    expect(fromKeycloakApplicationRoles(['user', 'recepcao', 'profissional']))
      .toBe(UserRole.PROFISSIONAL);
  });

  it('defaults to USER when no application role is assigned', () => {
    expect(fromKeycloakApplicationRoles(['offline_access', 'default-roles-appstart']))
      .toBe(UserRole.USER);
  });
});

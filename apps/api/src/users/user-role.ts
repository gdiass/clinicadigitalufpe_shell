import { UserRole } from '@prisma/client';

const KEYCLOAK_ROLE_BY_USER_ROLE: Record<UserRole, string> = {
  [UserRole.USER]: 'user',
  [UserRole.ADMIN]: 'admin',
  [UserRole.PROFISSIONAL]: 'profissional',
  [UserRole.RECEPCAO]: 'recepcao',
};

const USER_ROLE_PRIORITY = [
  UserRole.ADMIN,
  UserRole.PROFISSIONAL,
  UserRole.RECEPCAO,
  UserRole.USER,
] as const;

export const KEYCLOAK_APPLICATION_ROLES = Object.values(KEYCLOAK_ROLE_BY_USER_ROLE);

export function toKeycloakApplicationRole(role: UserRole): string {
  return KEYCLOAK_ROLE_BY_USER_ROLE[role];
}

export function fromKeycloakApplicationRoles(roles: string[]): UserRole {
  const assigned = new Set(roles);
  return USER_ROLE_PRIORITY.find(
    (role) => assigned.has(KEYCLOAK_ROLE_BY_USER_ROLE[role]),
  ) ?? UserRole.USER;
}

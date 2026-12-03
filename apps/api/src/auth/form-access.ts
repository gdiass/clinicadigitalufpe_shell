const formRolesByRealmRole = {
  'fichas-configurador': 'CONFIGURADOR',
  'fichas-preenchimento': 'PREENCHIMENTO',
  'fichas-supervisao': 'SUPERVISAO',
} as const;

const permissionsByRole = {
  CONFIGURADOR: [
    'TEMPLATE_CREATE', 'TEMPLATE_READ_OWN', 'TEMPLATE_UPDATE', 'TEMPLATE_DELETE',
    'PRONTUARIO_READ', 'TEMPLATE_READ_PUBLISHED',
  ],
  PREENCHIMENTO: ['PRONTUARIO_READ', 'TEMPLATE_READ_PUBLISHED', 'RECORD_READ', 'RECORD_WRITE'],
  SUPERVISAO: [
    'TEMPLATE_READ_ALL', 'TEMPLATE_REVIEW', 'PRONTUARIO_READ', 'TEMPLATE_READ_PUBLISHED', 'RECORD_READ',
  ],
} as const;

type FormRole = keyof typeof permissionsByRole;

export function formAccessFromRealmRoles(realmRoles: readonly string[]) {
  const roles = (Object.keys(formRolesByRealmRole) as (keyof typeof formRolesByRealmRole)[])
    .filter((role) => realmRoles.includes(role))
    .map((role): FormRole => formRolesByRealmRole[role]);
  return { roles, permissions: [...new Set(roles.flatMap((role) => [...permissionsByRole[role]]))] };
}

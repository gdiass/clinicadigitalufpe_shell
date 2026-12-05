const formRolesByRealmRole = {
  CLINICA_GESTOR_MODELO: 'CONFIGURADOR',
  CLINICA_PROFISSIONAL_SAUDE: 'PREENCHIMENTO',
  CLINICA_ALUNO_SAUDE: 'PREENCHIMENTO',
  CLINICA_GESTOR: 'SUPERVISAO',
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
  const roles = [...new Set(
    (Object.keys(formRolesByRealmRole) as (keyof typeof formRolesByRealmRole)[])
      .filter((role) => realmRoles.includes(role))
      .map((role): FormRole => formRolesByRealmRole[role]),
  )];
  return { roles, permissions: [...new Set(roles.flatMap((role) => [...permissionsByRole[role]]))] };
}

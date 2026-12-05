import { describe, expect, it } from 'vitest';
import { formAccessFromRealmRoles } from './form-access';

describe('formAccessFromRealmRoles', () => {
  it.each([
    ['CLINICA_GESTOR_MODELO', ['CONFIGURADOR']],
    ['CLINICA_PROFISSIONAL_SAUDE', ['PREENCHIMENTO']],
    ['CLINICA_ALUNO_SAUDE', ['PREENCHIMENTO']],
    ['CLINICA_GESTOR', ['SUPERVISAO']],
  ])('maps %s to %j', (realmRole, roles) => {
    expect(formAccessFromRealmRoles([realmRole]).roles).toEqual(roles);
  });

  it('deduplicates form roles coming from several realm roles', () => {
    const access = formAccessFromRealmRoles(['CLINICA_PROFISSIONAL_SAUDE', 'CLINICA_ALUNO_SAUDE']);
    expect(access.roles).toEqual(['PREENCHIMENTO']);
    expect(access.permissions).toEqual(['PRONTUARIO_READ', 'TEMPLATE_READ_PUBLISHED', 'RECORD_READ', 'RECORD_WRITE']);
  });

  it('ignores unknown and legacy roles', () => {
    expect(formAccessFromRealmRoles(['user', 'admin', 'CLINICA_MEDICO', 'fichas-configurador'])).toEqual({ roles: [], permissions: [] });
  });
});

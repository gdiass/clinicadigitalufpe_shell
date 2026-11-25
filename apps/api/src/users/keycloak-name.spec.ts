import { describe, expect, it } from 'vitest';
import { keycloakNameParts } from './keycloak-name';

describe('Keycloak user names', () => {
  it('splits a full name into required profile fields', () => {
    expect(keycloakNameParts('Recepção Clínica A')).toEqual({
      firstName: 'Recepção',
      lastName: 'Clínica A',
    });
  });

  it('duplicates a single name to satisfy the required last name', () => {
    expect(keycloakNameParts('Maria')).toEqual({
      firstName: 'Maria',
      lastName: 'Maria',
    });
  });
});

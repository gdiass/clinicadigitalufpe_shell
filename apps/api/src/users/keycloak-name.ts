export function keycloakNameParts(name: string): { firstName: string; lastName: string } {
  const [firstName, ...remaining] = name.trim().split(/\s+/);
  return {
    firstName,
    lastName: remaining.length > 0 ? remaining.join(' ') : firstName,
  };
}

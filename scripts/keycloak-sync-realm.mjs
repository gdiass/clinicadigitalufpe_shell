import { validateEnv } from './lib/env.mjs';

const APPLICATION_ROLES = [
  { name: 'profissional', description: 'Profissional de saúde' },
  { name: 'recepcao', description: 'Recepção da clínica' },
];

const env = validateEnv();
const realmAdminUrl = `${env.KEYCLOAK_BASE_URL.replace(/\/$/, '')}/admin/realms/${encodeURIComponent(env.KEYCLOAK_REALM)}`;

async function request(token, path, init = {}) {
  const response = await fetch(`${realmAdminUrl}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...init.headers,
    },
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Falha ao sincronizar Keycloak (${init.method ?? 'GET'} ${path}: ${response.status})${detail ? `: ${detail}` : ''}`,
    );
  }
  return response;
}

async function adminToken() {
  const response = await fetch(
    `${env.KEYCLOAK_BASE_URL.replace(/\/$/, '')}/realms/master/protocol/openid-connect/token`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'password',
        client_id: 'admin-cli',
        username: env.KEYCLOAK_ADMIN_USER,
        password: env.KEYCLOAK_ADMIN_PASSWORD,
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Não foi possível autenticar no Keycloak como administrador (${response.status}).`);
  }
  const token = await response.json();
  if (typeof token.access_token !== 'string') {
    throw new Error('O Keycloak não retornou um token administrativo válido.');
  }
  return token.access_token;
}

try {
  const token = await adminToken();

  for (const role of APPLICATION_ROLES) {
    const existing = await fetch(
      `${realmAdminUrl}/roles/${encodeURIComponent(role.name)}`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    if (existing.status === 404) {
      await request(token, '/roles', {
        method: 'POST',
        body: JSON.stringify(role),
      });
    } else if (!existing.ok) {
      throw new Error(`Não foi possível consultar o papel Keycloak "${role.name}" (${existing.status}).`);
    }
  }

  const clientsResponse = await request(
    token,
    `/clients?clientId=${encodeURIComponent(env.KEYCLOAK_ADMIN_CLIENT_ID)}`,
  );
  const clients = await clientsResponse.json();
  if (!Array.isArray(clients) || clients.length !== 1 || typeof clients[0].id !== 'string') {
    throw new Error('Cliente administrativo do Keycloak não foi encontrado de forma única.');
  }
  const client = clients[0];
  if (client.fullScopeAllowed !== true) {
    await request(token, `/clients/${encodeURIComponent(client.id)}`, {
      method: 'PUT',
      body: JSON.stringify({ ...client, fullScopeAllowed: true }),
    });
  }

  console.log('Perfis e permissões administrativas do Keycloak sincronizados.');
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

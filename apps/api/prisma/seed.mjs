import process from 'node:process';
import { URL, URLSearchParams } from 'node:url';
import pg from 'pg';

const { Client } = pg;
const { fetch } = globalThis;

const SEED_PASSWORD = 'ClinDig@2026!';
const SEED_USERS = [
  { email: 'nutes.gestor@clindig.local', name: 'NUTES Gestor', role: 'NUTES_GESTOR' },
  { email: 'nutes.analista.estoque@clindig.local', name: 'NUTES Analista de Estoque', role: 'NUTES_ANALISTA_ESTOQUE' },
  { email: 'nutes.analista.financas@clindig.local', name: 'NUTES Analista de Finanças', role: 'NUTES_ANALISTA_FINANCAS' },
  { email: 'nutes.analista.cadastro@clindig.local', name: 'NUTES Analista de Cadastro', role: 'NUTES_ANALISTA_CADASTRO' },
  { email: 'clinica.gestor@clindig.local', name: 'Gestor da Clínica', role: 'CLINICA_GESTOR' },
  { email: 'clinica.estagiario.adm@clindig.local', name: 'Estagiário Administrativo', role: 'CLINICA_ESTAGIARIO_ADM' },
  { email: 'clinica.gestor.modelo@clindig.local', name: 'Gestor de Modelos', role: 'CLINICA_GESTOR_MODELO' },
  { email: 'clinica.operador.estoque@clindig.local', name: 'Operador de Estoque', role: 'CLINICA_OPERADOR_ESTOQUE' },
  { email: 'clinica.financeiro.estoque@clindig.local', name: 'Financeiro do Estoque', role: 'CLINICA_FINANCEIRO_ESTOQUE' },
  { email: 'clinica.profissional.saude@clindig.local', name: 'Profissional de Saúde', role: 'CLINICA_PROFISSIONAL_SAUDE' },
  { email: 'clinica.aluno.saude@clindig.local', name: 'Aluno de Saúde', role: 'CLINICA_ALUNO_SAUDE' },
  { email: 'clinica.medico@clindig.local', name: 'Médico', role: 'CLINICA_MEDICO' },
  { email: 'clinica.medico.telesaude@clindig.local', name: 'Médico de Telessaúde', role: 'CLINICA_MEDICO_TELESAUDE' },
];

const MANAGED_ROLE_NAMES = new Set([
  'admin',
  'user',
  ...SEED_USERS.map(({ role }) => role),
]);

async function keycloakRequest(baseUrl, accessToken, path, init = {}) {
  const response = await fetch(`${baseUrl}/admin/realms/${encodeURIComponent(process.env.KEYCLOAK_REALM)}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
      ...init.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`Keycloak rejeitou a operação de seed em ${path} (${response.status}).`);
  }

  return response;
}

async function getKeycloakAdminToken(baseUrl) {
  const response = await fetch(`${baseUrl}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'admin-cli',
      username: process.env.KEYCLOAK_ADMIN_USER,
      password: process.env.KEYCLOAK_ADMIN_PASSWORD,
    }),
  });

  if (!response.ok) {
    throw new Error(`Não foi possível autenticar no Keycloak para executar o seed (${response.status}).`);
  }

  const payload = await response.json();
  if (typeof payload.access_token !== 'string') {
    throw new Error('Keycloak não retornou um token administrativo válido.');
  }

  return payload.access_token;
}

async function getOrCreateRealmRole(baseUrl, accessToken, roleName) {
  const roleUrl = `${baseUrl}/admin/realms/${encodeURIComponent(process.env.KEYCLOAK_REALM)}/roles/${encodeURIComponent(roleName)}`;
  const existingResponse = await fetch(roleUrl, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (existingResponse.ok) return existingResponse.json();
  if (existingResponse.status !== 404) {
    throw new Error(`Não foi possível consultar o cargo ${roleName} no Keycloak (${existingResponse.status}).`);
  }

  await keycloakRequest(baseUrl, accessToken, '/roles', {
    method: 'POST',
    body: JSON.stringify({
      name: roleName,
      description: 'Cargo de acesso provisionado pelo seed de desenvolvimento.',
    }),
  });

  const createdResponse = await keycloakRequest(
    baseUrl,
    accessToken,
    `/roles/${encodeURIComponent(roleName)}`,
  );
  return createdResponse.json();
}

async function ensureRealmRole(baseUrl, accessToken, userId, roleName) {
  const role = await getOrCreateRealmRole(baseUrl, accessToken, roleName);
  const mappingsResponse = await keycloakRequest(
    baseUrl,
    accessToken,
    `/users/${encodeURIComponent(userId)}/role-mappings/realm`,
  );
  const mappings = await mappingsResponse.json();

  if (!mappings.some((mapping) => mapping.name === roleName)) {
    await keycloakRequest(
      baseUrl,
      accessToken,
      `/users/${encodeURIComponent(userId)}/role-mappings/realm`,
      {
        method: 'POST',
        body: JSON.stringify([role]),
      },
    );
  }

  const obsoleteMappings = mappings.filter(
    (mapping) => MANAGED_ROLE_NAMES.has(mapping.name) && mapping.name !== roleName && mapping.name !== 'user',
  );
  if (obsoleteMappings.length > 0) {
    await keycloakRequest(
      baseUrl,
      accessToken,
      `/users/${encodeURIComponent(userId)}/role-mappings/realm`,
      {
        method: 'DELETE',
        body: JSON.stringify(obsoleteMappings),
      },
    );
  }

  if (!mappings.some((mapping) => mapping.name === 'user')) {
    const userRole = await getOrCreateRealmRole(baseUrl, accessToken, 'user');
    await keycloakRequest(
      baseUrl,
      accessToken,
      `/users/${encodeURIComponent(userId)}/role-mappings/realm`,
      {
        method: 'POST',
        body: JSON.stringify([userRole]),
      },
    );
  }
}

async function provisionKeycloakUser(baseUrl, accessToken, seedUser) {
  const usersUrl = new URL(`${baseUrl}/admin/realms/${encodeURIComponent(process.env.KEYCLOAK_REALM)}/users`);
  usersUrl.searchParams.set('username', seedUser.email);
  usersUrl.searchParams.set('exact', 'true');

  const usersResponse = await fetch(usersUrl, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!usersResponse.ok) {
    throw new Error(`Não foi possível consultar o usuário ${seedUser.email} no Keycloak.`);
  }

  let [user] = await usersResponse.json();
  if (!user) {
    const createResponse = await keycloakRequest(baseUrl, accessToken, '/users', {
      method: 'POST',
      body: JSON.stringify({
        username: seedUser.email,
        email: seedUser.email,
        firstName: seedUser.name,
        lastName: 'Clínica Digital',
        enabled: true,
        emailVerified: true,
      }),
    });
    const location = createResponse.headers.get('location');
    const id = location?.split('/').filter(Boolean).at(-1);
    if (!id) throw new Error(`Keycloak não retornou o identificador de ${seedUser.email}.`);
    user = { id };
  } else {
    await keycloakRequest(baseUrl, accessToken, `/users/${encodeURIComponent(user.id)}`, {
      method: 'PUT',
      body: JSON.stringify({
        ...user,
        username: seedUser.email,
        email: seedUser.email,
        firstName: seedUser.name,
        lastName: 'Clínica Digital',
        enabled: true,
        emailVerified: true,
      }),
    });
  }

  await keycloakRequest(
    baseUrl,
    accessToken,
    `/users/${encodeURIComponent(user.id)}/reset-password`,
    {
      method: 'PUT',
      body: JSON.stringify({
        type: 'password',
        value: SEED_PASSWORD,
        temporary: false,
      }),
    },
  );
  await ensureRealmRole(baseUrl, accessToken, user.id, seedUser.role);

  return user.id;
}

async function upsertLocalProfile(client, seedUser, keycloakUserId) {
  await client.query(
    `
      INSERT INTO "user_profiles" (
        "id", "keycloakUserId", "name", "email", "roleSnapshot",
        "isActiveLocal", "createdAt", "updatedAt"
      )
      VALUES (gen_random_uuid(), $1, $2, $3, 'USER', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT ("email") DO UPDATE SET
        "keycloakUserId" = EXCLUDED."keycloakUserId",
        "name" = EXCLUDED."name",
        "roleSnapshot" = EXCLUDED."roleSnapshot",
        "isActiveLocal" = true,
        "updatedAt" = CURRENT_TIMESTAMP
    `,
    [keycloakUserId, seedUser.name, seedUser.email],
  );
}

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const keycloakBaseUrl = process.env.KEYCLOAK_BASE_URL.replace(/\/$/, '');

  await client.connect();
  try {
    await client.query('SELECT 1');
    const accessToken = await getKeycloakAdminToken(keycloakBaseUrl);

    for (const seedUser of SEED_USERS) {
      const keycloakUserId = await provisionKeycloakUser(keycloakBaseUrl, accessToken, seedUser);
      await upsertLocalProfile(client, seedUser, keycloakUserId);
    }
  } finally {
    await client.end();
  }

  console.log('Seed da aplicação concluído.');
  console.log(`${SEED_USERS.length} perfis de acesso provisionados no Keycloak e no banco local.`);
  console.log(`Senha dos perfis de demonstração: ${SEED_PASSWORD}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

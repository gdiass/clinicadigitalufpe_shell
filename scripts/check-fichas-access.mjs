import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const shell = process.env.FICHAS_TEST_SHELL_API ?? 'http://localhost:3000/api/v1';
const forms = process.env.FICHAS_TEST_FORMS_API ?? 'http://localhost:3010/api/v1';
const origin = process.env.FICHAS_TEST_SHELL_ORIGIN ?? 'http://localhost:5173';

async function request(url, status, { method = 'GET', cookie, body } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      origin,
      ...(cookie && { cookie }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  assert.equal(response.status, status, method + ' ' + url);
  return response;
}

async function login(prefix) {
  const username = process.env[prefix + '_EMAIL'];
  const password = process.env[prefix + '_PASSWORD'];
  assert.ok(username && password, 'Configure ' + prefix + '_EMAIL e ' + prefix + '_PASSWORD');
  const response = await request(shell + '/auth/login', 200, { method: 'POST', body: { username, password } });
  const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
  assert.ok(cookie, 'O Shell deve emitir um cookie de sessão');
  const me = await (await request(shell + '/auth/me', 200, { cookie })).json();
  return { cookie, user: me.user };
}

const configurator = await login('FICHAS_TEST_CONFIG');
const admin = await login('FICHAS_TEST_ADMIN');
assert.equal(configurator.user.role, 'USER');
assert.ok(configurator.user.roles.includes('CONFIGURADOR'));
assert.ok(configurator.user.permissions.includes('TEMPLATE_READ_OWN'));
assert.ok(configurator.user.permissions.includes('TEMPLATE_UPDATE'));
assert.equal(admin.user.role, 'ADMIN');
assert.deepEqual(admin.user.roles, []);
assert.deepEqual(admin.user.permissions, []);

const templates = forms + '/form-templates';
const draft = await (await request(templates, 201, {
  method: 'POST',
  cookie: configurator.cookie,
  body: {
    name: 'Teste de permissões ' + randomUUID(),
    clinicalArea: 'CLINICA_MEDICA',
    sigtapCode: '03.01.01.007-2',
    responsibleName: 'Teste local',
  },
})).json();

try {
  assert.equal(draft.status, 'RASCUNHO');
  assert.equal(draft.ownerId, configurator.user.id);
  const structure = templates + '/' + draft.id + '/structure';
  const sections = templates + '/' + draft.id + '/sections';
  const opened = await (await request(structure, 200, { cookie: configurator.cookie })).json();
  assert.equal(opened.editable, true);
  const edited = await (await request(sections, 201, {
    method: 'POST', cookie: configurator.cookie, body: { title: 'Seção de teste' },
  })).json();
  assert.ok(edited.sections.some((section) => section.title === 'Seção de teste'));
  console.log('CONFIGURADOR (USER): abriu (200) e editou (201) o próprio rascunho.');

  await request(structure, 403, { cookie: admin.cookie });
  await request(sections, 403, {
    method: 'POST', cookie: admin.cookie, body: { title: 'Alteração bloqueada' },
  });
  console.log('ADMIN sem papel do módulo: leitura (403) e edição (403) bloqueadas.');
} finally {
  await request(templates + '/' + draft.id, 204, { method: 'DELETE', cookie: configurator.cookie });
}

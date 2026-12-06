import fs from 'node:fs';
import path from 'node:path';
import { validateEnv } from './lib/env.mjs';

try {
  const env = validateEnv();
  const outputDir = path.join(process.cwd(), 'infra', 'keycloak', 'realm-import');
  const outputPath = path.join(outputDir, `${env.KEYCLOAK_REALM}.realm.json`);
  const callbackUrl = `${env.API_BASE_URL.replace(/\/$/, '')}/api/v1/auth/callback`;
  const webBaseUrl = env.WEB_BASE_URL.replace(/\/$/, '');

  const realm = {
    realm: env.KEYCLOAK_REALM,
    enabled: true,
    displayName: 'Clínica Digital',
    passwordPolicy: `length(${env.KEYCLOAK_PASSWORD_MIN_LENGTH})`,
    roles: {
      realm: [
        { name: 'admin', description: 'Plataforma: administrador técnico do portal. O shell expõe como role=ADMIN e libera a tela de usuários.' },
        { name: 'user', description: 'Plataforma: usuário autenticado. O shell expõe como role=USER. Todo usuário tem este cargo.' },
        { name: 'NUTES_GESTOR', description: 'NUTES: gestor do núcleo. Audita os analistas e vê todas as métricas de todas as clínicas.' },
        { name: 'NUTES_ANALISTA_ESTOQUE', description: 'NUTES: vê o estoque de todas as clínicas.' },
        { name: 'NUTES_ANALISTA_FINANCAS', description: 'NUTES: administração e faturamento (BPA). Analisa as finanças de todas as clínicas.' },
        { name: 'NUTES_ANALISTA_CADASTRO', description: 'NUTES: vê todos os cadastros e conflitos de cadastro de todas as clínicas.' },
        { name: 'CLINICA_GESTOR', description: 'Clínica: aprova e desativa usuários; audita, aprova e cria fichas; define os médicos que podem iniciar teleatendimento; cadastra insumos, categorias e pacotes, opera o estoque, trata recebimentos e consulta relatórios.' },
        { name: 'CLINICA_ESTAGIARIO_ADM', description: 'Clínica: cadastra novos usuários (estagiários, funcionários) que ficam aguardando aprovação do gestor.' },
        { name: 'CLINICA_GESTOR_MODELO', description: 'Clínica: coordenação da clínica. Cria modelos de ficha.' },
        { name: 'CLINICA_OPERADOR_ESTOQUE', description: 'Clínica: opera o estoque (entradas, saídas, devoluções, recebimentos).' },
        { name: 'CLINICA_FINANCEIRO_ESTOQUE', description: 'Clínica: consulta métricas financeiras do estoque.' },
        { name: 'CLINICA_PROFISSIONAL_SAUDE', description: 'Clínica: médico ou enfermeiro. Preenche fichas.' },
        { name: 'CLINICA_ALUNO_SAUDE', description: 'Clínica: aluno da área de saúde. Preenche fichas.' },
        { name: 'CLINICA_MEDICO', description: 'Clínica: no prontuário, acessa e altera dados do paciente e acessa o histórico.' },
        { name: 'CLINICA_MEDICO_TELESAUDE', description: 'Clínica: inicia teleconsultas e vê as próprias consultas marcadas.' }
      ]
    },
    groups: [
      { name: 'admins', realmRoles: ['admin'] },
      { name: 'users', realmRoles: ['user'] }
    ],
    clients: [
      {
        clientId: env.KEYCLOAK_CLIENT_ID,
        name: 'Shell do portal (BFF)',
        enabled: true,
        protocol: 'openid-connect',
        publicClient: false,
        secret: env.KEYCLOAK_CLIENT_SECRET,
        standardFlowEnabled: true,
        directAccessGrantsEnabled: true,
        serviceAccountsEnabled: false,
        redirectUris: [callbackUrl],
        webOrigins: [webBaseUrl],
        baseUrl: env.API_BASE_URL,
        attributes: {
          'post.logout.redirect.uris': `${webBaseUrl}/*`
        },
        protocolMappers: [
          {
            name: 'realm roles in ID token',
            protocol: 'openid-connect',
            protocolMapper: 'oidc-usermodel-realm-role-mapper',
            consentRequired: false,
            config: {
              'user.attribute': 'foo',
              'claim.name': 'realm_access.roles',
              'jsonType.label': 'String',
              multivalued: 'true',
              'id.token.claim': 'true',
              'access.token.claim': 'false',
              'userinfo.token.claim': 'true'
            }
          }
        ]
      },
      {
        clientId: env.KEYCLOAK_ADMIN_CLIENT_ID,
        name: 'Shell do portal (gestão de usuários)',
        enabled: true,
        protocol: 'openid-connect',
        publicClient: false,
        secret: env.KEYCLOAK_ADMIN_CLIENT_SECRET,
        standardFlowEnabled: false,
        directAccessGrantsEnabled: false,
        serviceAccountsEnabled: true,
        fullScopeAllowed: false
      }
    ],
    users: [
      {
        username: `service-account-${env.KEYCLOAK_ADMIN_CLIENT_ID}`,
        enabled: true,
        serviceAccountClientId: env.KEYCLOAK_ADMIN_CLIENT_ID,
        clientRoles: {
          'realm-management': ['query-users', 'view-users', 'manage-users', 'view-realm']
        }
      },
      {
        username: env.DEV_ADMIN_EMAIL,
        email: env.DEV_ADMIN_EMAIL,
        enabled: true,
        emailVerified: true,
        firstName: env.DEV_ADMIN_NAME,
        lastName: 'Clínica Digital',
        realmRoles: ['admin'],
        groups: ['/admins'],
        credentials: [
          {
            type: 'password',
            value: env.DEV_ADMIN_PASSWORD,
            temporary: false
          }
        ]
      },
      {
        username: env.DEV_USER_EMAIL,
        email: env.DEV_USER_EMAIL,
        enabled: true,
        emailVerified: true,
        firstName: env.DEV_USER_NAME,
        lastName: 'Clínica Digital',
        realmRoles: ['user', 'CLINICA_PROFISSIONAL_SAUDE'],
        groups: ['/users'],
        credentials: [
          {
            type: 'password',
            value: env.DEV_USER_PASSWORD,
            temporary: false
          }
        ]
      }
    ]
  };

  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(realm, null, 2)}\n`);
  console.log(`Realm do Keycloak renderizado em ${outputPath}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

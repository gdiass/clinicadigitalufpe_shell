# Permissões de Fichas Clínicas no Keycloak

No console local do Keycloak (http://localhost:8080/admin/), selecione o realm
appstart (ou o configurado em KEYCLOAK_REALM). Em **Realm roles**, confira os
papéis abaixo. Em realms existentes, crie os que faltarem, pois a importação
inicial não atualiza um realm já importado.

| Papel no Keycloak | Perfil em /api/v1/auth/me |
| --- | --- |
| fichas-configurador | CONFIGURADOR |
| fichas-preenchimento | PREENCHIMENTO |
| fichas-supervisao | SUPERVISAO |

Em **Users → usuário → Role mapping → Assign role**, filtre por **Realm roles**,
selecione o papel do módulo e confirme. O papel global admin é independente.
As contas do seed começam sem papel de Fichas Clínicas.

Aplique a migração do Shell e gere o Prisma Client antes de iniciar a API
(pnpm db:migrate e pnpm --dir apps/api run prisma:generate, na raiz do Shell).
Saia e entre novamente após atribuir ou retirar um papel. O Shell guarda os papéis
do Keycloak na sessão no momento do login. Se uma retirada precisar valer de
imediato, revogue também as sessões locais do Shell para a conta. Sessões
anteriores à migração têm a lista de papéis do módulo vazia até o próximo login.

## Validação local

Inicie as APIs do Shell e de Formulários com FORM_ACCESS_SOURCE=shell no
ambiente de Formulários. Use duas contas de teste: um USER com
fichas-configurador e um ADMIN sem papel do módulo. No terminal da raiz do
Shell, disponibilize as credenciais no ambiente como FICHAS_TEST_CONFIG_EMAIL,
FICHAS_TEST_CONFIG_PASSWORD, FICHAS_TEST_ADMIN_EMAIL e FICHAS_TEST_ADMIN_PASSWORD.

~~~powershell
node scripts/check-fichas-access.mjs
~~~

O teste usa o login real do Shell, consulta /api/v1/auth/me e cria um rascunho
temporário. O Configurador deve abrir e editar o próprio rascunho. O ADMIN sem
permissão deve receber 403 nas duas operações. O script exclui logicamente o
rascunho ao terminar. Com portas personalizadas, ajuste FICHAS_TEST_SHELL_API,
FICHAS_TEST_FORMS_API (URLs até /api/v1) e FICHAS_TEST_SHELL_ORIGIN.

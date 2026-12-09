# Clínica Digital UFPE Shell

Shell da Clínica Digital UFPE e base pedagógica **high-opinionated** para
construção de aplicações web modernas com **NestJS**, **React**, **PostgreSQL
(Prisma ORM)** e autenticação federada **Keycloak (OIDC)** via **Backend for
Frontend (BFF)**. Os domínios funcionais são entregues como MFEs independentes;
consulte o [catálogo de módulos](docs/module-catalog.md).

---

## Destaques do Template

- **Arquitetura BFF Segura:** O frontend nunca manipula credenciais ou tokens JWT; a comunicação é protegida por cookies `HttpOnly` com sessões opacas salvas no banco e proteção contra CSRF.
- **Tipagem Estrita Ponta a Ponta:** Contrato exportado em **OpenAPI 3.0** com geração automática de cliente TypeScript via **Orval** (`@/lib/api-client`).
- **Interface React Moderna:** React 19, Vite 8, Tailwind CSS, tema claro/escuro com prevenção de *flicker*, gerenciamento de dados remotos com **TanStack Query** e formulários com **React Hook Form + Zod**.
- **Governança de Dados:** Migrações versionadas, controle de propriedade (*ownership*) e remoção lógica (*soft delete*).
- **Tutor de IA Integrado:** Skills pedagógicas em `.agent/skills/` que orientam o aluno passo a passo na criação de novos módulos.

---

## Início Rápido

### 1. Para criar o seu próprio projeto (Fluxo do Aluno)
Recomendamos o uso do **GitHub Codespaces** para não precisar configurar nada na sua máquina.

1. Clique no botão verde **"Use this template"** no topo desta página e crie o seu próprio repositório.
2. Abra o repositório recém-criado no **Codespaces** (ou clone localmente).
3. No terminal do VSCode, rode o comando mágico de configuração:

```bash
# O assistente vai renomear os arquivos, instalar dependências e subir o banco de dados
bash ./setup.sh --in-place --bootstrap
```
O script fará algumas perguntas (nome do projeto, portas) e vai transformar esse template no seu projeto final de forma automática!

> ⚠️ **Atenção no Codespaces (Erro de CORS/CSRF):**
> Se ao tentar fazer login o painel mostrar "Origem não permitida" ou "CORS error", é porque o backend foi feito para proteger contra acessos de URLs desconhecidas. Abra o seu arquivo `.env` e troque os `http://localhost` para as URLs públicas que o Codespaces gerou para você (mantendo as portas):
> ```env
> API_BASE_URL=https://NOME-DO-SEU-CODESPACE-3000.app.github.dev
> WEB_BASE_URL=https://NOME-DO-SEU-CODESPACE-5173.app.github.dev
> KEYCLOAK_BASE_URL=https://NOME-DO-SEU-CODESPACE-8080.app.github.dev
> ```
> Após alterar o `.env`, reinicie o servidor (`pnpm dev`) para ele ler as novas URLs!

---

### 2. Para rodar e contribuir com o Template (Ambiente Local)
Se você quer fazer alterações no template original em si, siga o fluxo de desenvolvimento local:

```bash
# 1. Habilitar o pnpm e instalar as dependências do template
corepack enable
pnpm install

# 2. Copiar variáveis de ambiente
cp .env.example .env

# 3. Executar setup completo (PostgreSQL + Keycloak + Migrations + Seed + Contratos)
pnpm run setup

# 4. Iniciar servidores de desenvolvimento (API + Web)
pnpm dev
```

Acesse a aplicação em: **[http://localhost:5173](http://localhost:5173)**  
Documentação da API Swagger em: **[http://localhost:3000/api/v1/docs](http://localhost:3000/api/v1/docs)**

---

## Espelhamento do GitLab para o GitHub

O pipeline do GitLab espelha automaticamente o repositório para o GitHub após
um merge na branch padrão. Para habilitar esse job:

1. Crie no GitHub um repositório vazio, sem README, `.gitignore` ou licença.
2. Crie um token do GitHub com permissão de escrita no conteúdo desse
   repositório.
3. Cadastre no GitLab, em **Settings > CI/CD > Variables**, as variáveis
   protegidas:
   - `GITHUB_TOKEN`: token do GitHub, marcado como **Masked** e **Protected**.
   - `GITHUB_REPOSITORY`: ex: `nickusuario/clinicadigitalufpe_shell`, marcado como
     **Protected**.

O token não deve ser commitado no repositório. O job falha explicitamente se
essas variáveis não estiverem configuradas ou se o repositório de destino ainda
não existir.

---

## Credenciais Padrão de Desenvolvimento

| Usuário | E-mail | Senha | Papel | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| **Administrador** | `admin@appstart.local` | `admin` (ou `ChangeMe123456!`) | `ADMIN` | Gestão de usuários e visão global |
| **Aluno / Usuário** | `user@appstart.local` | `aluno` (ou `ChangeMe123456!`) | `USER` | Autoatendimento e módulo de tarefas |

O comando `pnpm db:seed` também provisiona, no Keycloak e no banco local, os
perfis abaixo. Todos usam a senha `ClinDig@2026!`:

| E-mail | Cargo de domínio |
| :--- | :--- |
| `nutes.gestor@clindig.local` | `NUTES_GESTOR` |
| `nutes.analista.estoque@clindig.local` | `NUTES_ANALISTA_ESTOQUE` |
| `nutes.analista.financas@clindig.local` | `NUTES_ANALISTA_FINANCAS` |
| `nutes.analista.cadastro@clindig.local` | `NUTES_ANALISTA_CADASTRO` |
| `clinica.gestor@clindig.local` | `CLINICA_GESTOR` |
| `clinica.estagiario.adm@clindig.local` | `CLINICA_ESTAGIARIO_ADM` |
| `clinica.gestor.modelo@clindig.local` | `CLINICA_GESTOR_MODELO` |
| `clinica.operador.estoque@clindig.local` | `CLINICA_OPERADOR_ESTOQUE` |
| `clinica.financeiro.estoque@clindig.local` | `CLINICA_FINANCEIRO_ESTOQUE` |
| `clinica.profissional.saude@clindig.local` | `CLINICA_PROFISSIONAL_SAUDE` |
| `clinica.aluno.saude@clindig.local` | `CLINICA_ALUNO_SAUDE` |
| `clinica.medico@clindig.local` | `CLINICA_MEDICO` |
| `clinica.medico.telesaude@clindig.local` | `CLINICA_MEDICO_TELESAUDE` |

---

## Arquitetura do Sistema

```text
Browser (React SPA) <--- Cookies HttpOnly ---> NestJS API (BFF) <--- OIDC PKCE ---> Keycloak IdP
                                                     |
                                                     v
                                             PostgreSQL (Prisma)
                                        (Perfis, Sessões)
```

O Shell compõe os MFEs de Agenda, Estoque, Produção e BPA, Gestão e indicadores,
Prontuário, Fichas Clínicas, Telessaúde e o módulo de referência Tarefas. Cada MFE possui
processos e banco próprios no desenvolvimento local. A decisão está registrada
no [ADR-007](docs/decisions/ADR-007-independent-mfe-modules.md).

---

## Documentação Técnica e Decisões (ADRs)

| Documento | Descrição |
| :--- | :--- |
| [docs/architecture-overview.md](docs/architecture-overview.md) | Visão geral da arquitetura, topologia, diagramas Mermaid e catálogo de rotas |
| [docs/module-catalog.md](docs/module-catalog.md) | Módulos, repositórios e portas locais |
| [docs/feature-development-guide.md](docs/feature-development-guide.md) | Guia prático para criar funcionalidades em um MFE |
| [docs/testing-strategy-guide.md](docs/testing-strategy-guide.md) | Pirâmide de testes, comandos, escopos e exemplos |
| [docs/educator-guide.md](docs/educator-guide.md) | Manual para professores, preparação de turmas e exercícios práticos |
| [docs/observability-and-troubleshooting.md](docs/observability-and-troubleshooting.md) | Logs estruturados, correlação `requestId` e health checks |
| [docs/glossary-and-concepts.md](docs/glossary-and-concepts.md) | Glossário de conceitos da plataforma e dos MFEs |
| [docs/decisions/](docs/decisions/) | Registros de Decisão de Arquitetura (ADR-001 a ADR-007) |

---

## Skills de Apoio ao Desenvolvedor (AI Agents)

O repositório inclui skills pedagógicas prontas em `.agent/skills/`:
- **`appstart-feature-tutor`:** Tutor interativo que conduz o aluno passo a passo na criação de novas funcionalidades com checkpoints de validação.
- **`appstart-sync-docs`:** Sincronizador que audita e atualiza diagramas e documentações após alterações no código.
- **`appstart-architecture-review`:** Auditor de conformidade arquitetural e segurança.

---

## Mapa de Comandos do Repositório

```bash
# Desenvolvimento & Setup
pnpm run setup          # Executa o provisionamento inicial completo
pnpm dev            # Inicia API (3000) e Web (5173) em paralelo
pnpm scaffold       # Scaffolding interativo para criar novos projetos derivados

# Banco de Dados & Migrations
pnpm db:up          # Sobe o PostgreSQL via Docker
pnpm db:down        # Para o PostgreSQL mantendo os volumes
pnpm db:migrate     # Aplica migrations do Prisma
pnpm db:seed        # Executa o seed de dados
pnpm db:studio      # Abre a interface visual do Prisma Studio

# Autenticação (Keycloak)
pnpm auth:up        # Sobe o Keycloak e PostgreSQL
pnpm auth:down      # Para o Keycloak

# Contrato & Type-Safety
pnpm api:generate   # Gera openapi.json e o cliente TypeScript via Orval
pnpm api:check      # Valida se o cliente gerado está sincronizado com a API

# Qualidade & Testes
pnpm test           # Executa os testes do backend e frontend
pnpm docs:check     # Valida a integridade dos guias, ADRs, rotas e modelos
pnpm check:all      # Validação completa (testes + build + api:check + docs:check)
```

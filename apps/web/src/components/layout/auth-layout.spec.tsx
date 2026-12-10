import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../context/theme-context';
import { AuthLayout } from './auth-layout';

const mockLogout = vi.fn();
const mockManageAccount = vi.fn();
const mockAuth = vi.hoisted(() => ({
  user: {
    id: 'usr-1',
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    role: 'ADMIN',
    roles: [] as string[],
    realmRoles: ['admin'] as string[],
    permissions: [] as string[],
  },
  isAdmin: true,
}));

vi.mock('../../context/auth-context', () => ({
  useAuth: () => ({
    user: mockAuth.user,
    isAuthenticated: true,
    isAdmin: mockAuth.isAdmin,
    logout: mockLogout,
    manageAccount: mockManageAccount,
  }),
}));

describe('AuthLayout', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('appstart_sidebar_collapsed', 'false');
    mockAuth.user = {
      id: 'usr-1',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: 'ADMIN',
      roles: [],
      realmRoles: ['admin'],
      permissions: [],
    };
    mockAuth.isAdmin = true;
  });

  it('renders categorized sidebar and opens user dropdown in header', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <MemoryRouter>
            <AuthLayout />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    // Sidebar branding and category headings
    expect(screen.getAllByRole('img', { name: 'Clínica Digital UFPE' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Visão Geral').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Módulos').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Tarefas')).toBeInTheDocument();
    expect(screen.getByText('Usuários')).toBeInTheDocument();

    // User dropdown button in header
    const userButton = screen.getByLabelText('Menu do usuário');
    expect(userButton).toBeInTheDocument();

    // Open dropdown
    fireEvent.click(userButton);
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getAllByText('Central de Segurança').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Encerrar Sessão (Sair)')).toBeInTheDocument();
  });

  it('assina o rodapé com o logo do CIn seguido de LEI • CIn/UFPE', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <MemoryRouter>
            <AuthLayout />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    const signature = screen.getByText('LEI • CIn/UFPE');
    expect(signature.previousElementSibling?.querySelector('img')).toHaveAttribute(
      'alt',
      'Centro de Informática da UFPE',
    );
  });
});

describe('AuthLayout — grupo Prontuário no menu', () => {
  const subitens = [
    { nome: 'Pacientes', rota: '/records/pacientes' },
    { nome: 'Em atendimento', rota: '/records/em-atendimento' },
    { nome: 'Meus rascunhos', rota: '/records/meus-rascunhos' },
    { nome: 'Resultados pendentes', rota: '/records/resultados-pendentes' },
  ];

  const renderizar = (rota = '/') => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <MemoryRouter initialEntries={[rota]}>
            <AuthLayout />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );
  };

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('appstart_sidebar_collapsed', 'false');
    mockAuth.user = {
      id: 'usr-2',
      name: 'Dra. Ada',
      email: 'medica@example.com',
      role: 'USER',
      roles: [],
      realmRoles: ['user', 'CLINICA_MEDICO'],
      permissions: [],
    };
    mockAuth.isAdmin = false;
  });

  it('começa fechado fora do módulo e o botão do grupo recebe o foco', () => {
    renderizar('/');

    const grupo = screen.getByRole('button', { name: 'Prontuário' });
    expect(grupo.tagName).toBe('BUTTON');
    expect(grupo).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Em atendimento' })).not.toBeInTheDocument();

    grupo.focus();
    expect(grupo).toHaveFocus();
  });

  it('abre e fecha o grupo mostrando os quatro sub-itens com as rotas do módulo', () => {
    renderizar('/');
    const grupo = screen.getByRole('button', { name: 'Prontuário' });

    fireEvent.click(grupo);

    expect(grupo).toHaveAttribute('aria-expanded', 'true');
    for (const { nome, rota } of subitens) {
      expect(screen.getByRole('link', { name: nome })).toHaveAttribute('href', rota);
    }

    fireEvent.click(grupo);

    expect(grupo).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Em atendimento' })).not.toBeInTheDocument();
  });

  it('abre o grupo e destaca o sub-item quando o usuário já está no módulo', () => {
    renderizar('/records/em-atendimento');

    const grupo = screen.getByRole('button', { name: 'Prontuário' });
    expect(grupo).toHaveAttribute('aria-expanded', 'true');
    expect(grupo.className).toContain('bg-sidebar-active');
    expect(screen.getByRole('link', { name: 'Em atendimento' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Pacientes' })).not.toHaveAttribute('aria-current');
  });

  it('não destaca o grupo quando o usuário está em outro módulo', () => {
    renderizar('/templates');

    const grupo = screen.getByRole('button', { name: 'Prontuário' });
    expect(grupo.className).not.toContain('bg-sidebar-active');
  });

  it('no modo só ícones, clicar expande o menu e abre o grupo', () => {
    localStorage.setItem('appstart_sidebar_collapsed', 'true');
    renderizar('/');

    fireEvent.click(screen.getByTitle('Prontuário'));

    const grupo = screen.getByRole('button', { name: 'Prontuário' });
    expect(grupo).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Pacientes' })).toHaveAttribute('href', '/records/pacientes');
    expect(localStorage.getItem('appstart_sidebar_collapsed')).toBe('false');
  });
});

describe('AuthLayout — acesso ao menu por cargos', () => {
  const renderizar = (rota = '/') => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <MemoryRouter initialEntries={[rota]}>
            <AuthLayout />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );
  };

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('appstart_sidebar_collapsed', 'false');
  });

  it('exibe os submenus de recepção somente para perfis autorizados', () => {
    mockAuth.user = {
      id: 'usr-3',
      name: 'Atendimento',
      email: 'atendimento@example.com',
      role: 'USER',
      roles: [],
      realmRoles: ['user', 'CLINICA_ESTAGIARIO_ADM'],
      permissions: [],
    };
    mockAuth.isAdmin = false;

    renderizar();
    fireEvent.click(screen.getByRole('button', { name: 'Fluxo assistencial' }));

    expect(screen.getByRole('link', { name: 'Agenda' })).toHaveAttribute('href', '/schedules/home');
    expect(screen.getByRole('link', { name: 'Novo agendamento' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Confirmações/ })).toHaveAttribute(
      'href',
      '/schedules/confirmations',
    );
    expect(screen.getByRole('link', { name: 'Pacientes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'E-mails enviados' })).toBeInTheDocument();
  });

  it('oculta operações de recepção do perfil profissional sem ocultar a agenda', () => {
    mockAuth.user = {
      id: 'usr-4',
      name: 'Dr. Alan',
      email: 'alan@example.com',
      role: 'USER',
      roles: [],
      realmRoles: ['user', 'CLINICA_MEDICO'],
      permissions: [],
    };
    mockAuth.isAdmin = false;

    renderizar();
    fireEvent.click(screen.getByRole('button', { name: 'Fluxo assistencial' }));

    expect(screen.getByRole('link', { name: 'Agenda' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Novo agendamento' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Confirmações/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pacientes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'E-mails enviados' })).not.toBeInTheDocument();
  });

  it('prioriza o perfil profissional quando o usuário também possui cargo de recepção', () => {
    mockAuth.user = {
      id: 'usr-4b',
      name: 'Dra. Gestora',
      email: 'gestora.medica@example.com',
      role: 'USER',
      roles: [],
      realmRoles: ['user', 'CLINICA_MEDICO', 'CLINICA_GESTOR'],
      permissions: [],
    };
    mockAuth.isAdmin = false;

    renderizar();
    fireEvent.click(screen.getByRole('button', { name: 'Fluxo assistencial' }));

    expect(screen.getByRole('link', { name: 'Agenda' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Confirmações/ })).not.toBeInTheDocument();
  });

  it.each([
    ['Estoque e insumos', 'CLINICA_OPERADOR_ESTOQUE', 'link'],
    ['Produção e BPA', 'NUTES_ANALISTA_FINANCAS', 'button'],
    ['Gestão e indicadores', 'NUTES_GESTOR', 'link'],
    ['Prontuário', 'CLINICA_PROFISSIONAL_SAUDE', 'button'],
    ['Fichas Clínicas', 'CLINICA_GESTOR_MODELO', 'link'],
    ['Telessaúde', 'CLINICA_MEDICO_TELESAUDE', 'link'],
  ] as const)('exibe %s para o cargo %s', (label, role, elementRole) => {
    mockAuth.user = {
      id: `usr-${role}`,
      name: 'Usuária autorizada',
      email: 'autorizada@example.com',
      role: 'USER',
      roles: [],
      realmRoles: ['user', role],
      permissions: [],
    };
    mockAuth.isAdmin = false;

    renderizar();

    expect(screen.getByRole(elementRole, { name: label })).toBeInTheDocument();
  });

  it('mantém itens sem cargo e oculta módulos não atribuídos', () => {
    mockAuth.user = {
      id: 'usr-5',
      name: 'Usuária',
      email: 'usuario@example.com',
      role: 'USER',
      roles: [],
      realmRoles: ['user'],
      permissions: [],
    };
    mockAuth.isAdmin = false;

    renderizar();

    expect(screen.getByRole('link', { name: 'Início' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Tarefas/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fluxo assistencial' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Estoque e insumos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Produção e BPA' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Gestão e indicadores' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Prontuário' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Fichas Clínicas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Telessaúde' })).not.toBeInTheDocument();
  });

  it('não mostra o estoque ao gestor do NUTES, que o módulo de estoque não atende', () => {
    mockAuth.user = {
      id: 'usr-6',
      name: 'Gestor NUTES',
      email: 'nutes.gestor@example.com',
      role: 'USER',
      roles: [],
      realmRoles: ['user', 'NUTES_GESTOR'],
      permissions: [],
    };
    mockAuth.isAdmin = false;

    renderizar();

    expect(screen.queryByRole('link', { name: 'Estoque e insumos' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gestão e indicadores' })).toBeInTheDocument();
  });

  it('considera perfis derivados pelo Shell e normaliza o valor recebido', () => {
    mockAuth.user = {
      id: 'usr-6',
      name: 'Gestora de modelos',
      email: 'modelos@example.com',
      role: 'USER',
      roles: [' configurador '],
      realmRoles: ['user'],
      permissions: [],
    };
    mockAuth.isAdmin = false;

    renderizar();

    expect(screen.getByRole('link', { name: 'Fichas Clínicas' })).toBeInTheDocument();
  });
});

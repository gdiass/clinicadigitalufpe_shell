import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../context/theme-context';
import { AuthLayout } from './auth-layout';

const mockLogout = vi.fn();
const mockManageAccount = vi.fn();

vi.mock('../../context/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'usr-1', name: 'Ada Lovelace', email: 'ada@example.com', role: 'ADMIN' },
    isAuthenticated: true,
    isAdmin: true,
    logout: mockLogout,
    manageAccount: mockManageAccount,
  }),
}));

describe('AuthLayout', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('appstart_sidebar_collapsed', 'false');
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
    expect(screen.getByText('Clínica Digital UFPE')).toBeInTheDocument();
    expect(screen.getAllByText('Visão Geral').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Módulos').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Tarefas (Demo)')).toBeInTheDocument();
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

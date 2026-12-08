import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/theme-context';
import { LoginPage } from './login-page';

const mockLogin = vi.fn();

vi.mock('../context/auth-context', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    isLoading: false,
    login: mockLogin,
  }),
}));

function renderLoginPage(initialEntry = '/login') {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LoginPage />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    mockLogin.mockReset();
  });

  it('renders native login form with username and password fields', () => {
    renderLoginPage();

    expect(screen.getByText('Clínica Digital UFPE')).toBeInTheDocument();
    expect(screen.getByText('Entrar na Conta')).toBeInTheDocument();
    expect(screen.getByLabelText(/Usuário ou E-mail/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Sua senha secreta/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Entrar no Sistema/i })).toBeInTheDocument();
  });

  it('lists the test users and no longer shows the old template credentials', () => {
    renderLoginPage();

    expect(screen.getByText(/Usuários de teste/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /CLINICA_MEDICO_TELESAUDE/ })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(13);
    expect(screen.queryByText(/ChangeMe123456!/)).not.toBeInTheDocument();
    expect(screen.queryByText(/appstart\.local/)).not.toBeInTheDocument();
  });

  it('fills email and password when a test user is clicked', () => {
    renderLoginPage();

    fireEvent.click(screen.getByRole('button', { name: /^NUTES_GESTOR/ }));

    expect(screen.getByLabelText(/Usuário ou E-mail/i)).toHaveValue('nutes.gestor@clindig.local');
    expect(screen.getByPlaceholderText(/Sua senha secreta/i)).toHaveValue('ClinDig@2026!');
  });

  it('submits credentials and calls direct login', async () => {
    mockLogin.mockResolvedValueOnce({
      id: 'usr-1',
      name: 'Admin User',
      email: 'admin@clindig.local',
      role: 'ADMIN',
    });

    renderLoginPage('/login?returnTo=%2Fprofile');

    fireEvent.change(screen.getByLabelText(/Usuário ou E-mail/i), {
      target: { value: 'admin@clindig.local' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Sua senha secreta/i), {
      target: { value: 'senha-de-teste' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Entrar no Sistema/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        username: 'admin@clindig.local',
        password: 'senha-de-teste',
      });
    });
  });

  it('displays error feedback when credentials are rejected', async () => {
    mockLogin.mockRejectedValueOnce(new Error('E-mail ou senha incorretos.'));

    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/Usuário ou E-mail/i), {
      target: { value: 'wronguser' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Sua senha secreta/i), {
      target: { value: 'wrongpass' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Entrar no Sistema/i }));

    await waitFor(() => {
      expect(screen.getByText('E-mail ou senha incorretos.')).toBeInTheDocument();
    });
  });
});

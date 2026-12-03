import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/theme-context';
import * as apiClient from '../lib/api-client';
import { RegistrationPage } from './registration-page';
import { basicDataSchema, emptyBasicData } from './registration-model';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function addressResponse(data: { logradouro?: string; erro?: boolean | string }) {
  return new Response(JSON.stringify(data));
}

function openRegistration() {
  render(<ThemeProvider><MemoryRouter><RegistrationPage /></MemoryRouter></ThemeProvider>);
}

function startPatient() {
  fireEvent.click(screen.getByRole('button', { name: 'Começar cadastro de paciente' }));
}

function fillBasicData() {
  for (const [label, value] of [
    [/Nome completo/, 'Maria Silva'], [/CPF/, '529.982.247-25'],
    [/Data de nascimento/, '2000-01-15'], [/Telefone \/ WhatsApp/, '(81) 99999-9999'],
    [/E-mail/, 'maria@example.com'],
  ] as const) fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillAddress() {
  fireEvent.change(screen.getByLabelText(/CEP/), { target: { value: '50000000' } });
  fireEvent.change(screen.getByLabelText(/^Rua/), { target: { value: 'Rua das Flores' } });
  fireEvent.change(screen.getByLabelText(/^Número \*/), { target: { value: '10' } });
}

describe('Cadastro — KAN-80 e KAN-81', () => {
  it('oferece os cinco perfis nos dois grupos e mantém o perfil ao voltar', () => {
    openRegistration();
    expect(screen.getByRole('heading', { name: 'Sou paciente' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Começar cadastro de paciente' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2. Dados básicos' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Equipe e instituições' }));
    for (const name of ['Selecionar clínica', 'Selecionar profissional administrativo', 'Selecionar profissional de saúde', 'Selecionar estudante / estagiário']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar clínica' }));
    expect(screen.getByText('Perfil: Clínica')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByText('Perfil selecionado')).toBeInTheDocument();
  });

  it('bloqueia avanço com campos vazios e mostra erros associados aos campos', async () => {
    openRegistration(); startPatient();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(9));
    expect(screen.getByLabelText(/CPF/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('heading', { level: 1, name: 'Dados básicos' })).toBeInTheDocument();
  });

  it('preserva valores, valida etapas, confirma a senha e cria a conta do paciente', async () => {
    const fetchAddress = vi.fn().mockResolvedValue(addressResponse({ logradouro: 'Rua das Flores' }));
    vi.stubGlobal('fetch', fetchAddress);
    const registrationSpy = vi.spyOn(apiClient, 'registrationControllerRegister').mockResolvedValue({
      status: 201,
      headers: new Headers(),
      data: { isActive: true, role: 'PACIENTE', requestedRole: null },
    } as never);
    openRegistration(); startPatient(); fillBasicData();
    fireEvent.change(screen.getByLabelText(/CEP/), { target: { value: '50000000' } });
    expect(screen.getByLabelText(/CEP/)).toHaveValue('50000-000');
    await waitFor(() => expect(screen.getByLabelText(/^Rua/)).toHaveValue('Rua das Flores'));
    expect(fetchAddress).toHaveBeenCalledWith('https://viacep.com.br/ws/50000000/json/', expect.anything());
    expect(screen.getByLabelText(/^Número \*/)).toHaveValue('');
    fireEvent.change(screen.getByLabelText(/^Rua/), { target: { value: 'Rua das Flores Nova' } });
    fireEvent.change(screen.getByLabelText(/^Número \*/), { target: { value: 'S/N' } });
    const cns = screen.getByLabelText(/Cartão SUS/);
    expect(cns).toBeRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await screen.findByText('Informe os 15 dígitos do Cartão SUS.');
    expect(screen.getByRole('heading', { level: 1, name: 'Dados básicos' })).toBeInTheDocument();
    fireEvent.change(cns, { target: { value: '012abc3' } });
    expect(cns).toHaveValue('012 3');
    await waitFor(() => expect(cns).toHaveAttribute('aria-invalid', 'true'));
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await screen.findByText('Informe os 15 dígitos do Cartão SUS.');
    fireEvent.change(screen.getByLabelText(/Cartão SUS/), { target: { value: '01234567890123456789' } });
    fireEvent.click(screen.getByLabelText('Sim', { selector: 'input[name="usesSocialName"]' }));
    fireEvent.change(screen.getByLabelText(/Como você prefere/), { target: { value: 'Mari' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await screen.findByRole('heading', { level: 1, name: 'Dados específicos' });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
    expect(await screen.findByText('Mari')).toBeInTheDocument();
    const reviewSections = ['Dados pessoais', 'Formas de contato', 'Endereço'];
    expect(screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual(reviewSections);
    expect(within(screen.getByRole('region', { name: 'Dados pessoais' })).getByText('012 3456 7890 1234')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Formas de contato' })).getByText('(81) 99999-9999')).toBeInTheDocument();
    for (const value of ['50000-000', 'Rua das Flores Nova', 'S/N', '529.982.247-25']) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(screen.queryByText('Complemento')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '2. Dados básicos' }));
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue('Maria Silva');
    expect(screen.getByLabelText(/^Rua/)).toHaveValue('Rua das Flores Nova');
    expect(screen.getByLabelText(/^Número \*/)).toHaveValue('S/N');
    expect(screen.getByLabelText(/Cartão SUS/)).toHaveValue('012 3456 7890 1234');
    expect(screen.getByLabelText(/Telefone/)).toHaveValue('(81) 99999-9999');
    expect(screen.getByLabelText(/CPF/)).toHaveValue('529.982.247-25');
    expect(screen.getByLabelText(/Como você prefere/)).toHaveValue('Mari');
    fireEvent.change(screen.getByLabelText(/E-mail/), { target: { value: 'invalido' } });
    fireEvent.click(screen.getByRole('button', { name: '4. Revisão' }));
    await screen.findByText('Informe um e-mail válido.');
    expect(screen.getByRole('heading', { level: 1, name: 'Dados básicos' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/E-mail/), { target: { value: 'maria@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await screen.findByRole('heading', { level: 1, name: 'Dados específicos' });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
    await screen.findByRole('heading', { level: 1, name: 'Revise as informações' });
    fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'uma-senha-segura-123' } });
    fireEvent.change(screen.getByLabelText(/Confirme a senha/), { target: { value: 'senha-diferente-456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('A confirmação de senha não corresponde.')).toBeInTheDocument();
    expect(registrationSpy).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Confirme a senha/), { target: { value: 'uma-senha-segura-123' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Criar conta' }));
    await screen.findByRole('status');
    expect(screen.getByText(/já pode ser usada para acessar o sistema/)).toBeInTheDocument();
    expect(registrationSpy).toHaveBeenCalledWith(expect.objectContaining({
      profile: 'PACIENTE',
      cpf: '52998224725',
      password: 'uma-senha-segura-123',
      confirmPassword: 'uma-senha-segura-123',
      postalCode: '50000000',
      street: 'Rua das Flores Nova',
      houseNumber: 'S/N',
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar novo cadastro' }));
    startPatient();
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue('');
  });

  it('organiza a etapa em três seções e mantém o nome social condicional', () => {
    openRegistration(); startPatient();
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual([
      '1. Dados pessoais', '2. Formas de contato', '3. Endereço',
    ]);
    const personal = within(screen.getByRole('region', { name: '1. Dados pessoais' }));
    expect(personal.queryByLabelText(/Como você prefere/)).toBeNull();
    expect(personal.getAllByRole('radio').map(radio => radio.parentElement?.textContent))
      .toEqual(['Sim', 'Não', 'Prefiro não informar']);
    fireEvent.click(personal.getByRole('radio', { name: 'Sim' }));
    expect(personal.getAllByLabelText(/Nome completo|Como você prefere|Data de nascimento|Identidade de gênero|Raça\/cor|CPF|Cartão SUS/)
      .map(input => input.getAttribute('name'))).toEqual(['name', 'socialName', 'birthDate', 'gender', 'race', 'cpf', 'cns']);
    fireEvent.click(personal.getByRole('radio', { name: 'Não' }));
    expect(personal.queryByLabelText(/Como você prefere/)).toBeNull();
    for (const [name, expected] of [
      ['2. Formas de contato', ['email', 'phone']],
      ['3. Endereço', ['cep', 'street', 'houseNumber', 'complement']],
    ] as const) {
      expect(within(screen.getByRole('region', { name })).getAllByRole('textbox')
        .map(input => input.getAttribute('name'))).toEqual(expected);
    }
  });

  it('valida o contato de emergência em conjunto na etapa 3 e preserva as respostas na revisão e ao voltar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(addressResponse({ logradouro: 'Rua das Flores' })));
    openRegistration(); startPatient(); fillBasicData();
    expect(screen.queryByText('Contato de emergência')).toBeNull();
    expect(screen.queryByLabelText(/Tipo sanguíneo/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Identidade de gênero/), { target: { value: 'Mulher' } });
    fireEvent.change(screen.getByLabelText(/Raça\/cor/), { target: { value: 'Parda' } });
    fireEvent.change(screen.getByLabelText(/Cartão SUS/), { target: { value: '123456789012345' } });
    fireEvent.change(screen.getByLabelText(/CEP/), { target: { value: '50000000' } });
    await waitFor(() => expect(screen.getByLabelText(/^Rua/)).toHaveValue('Rua das Flores'));
    fireEvent.change(screen.getByLabelText(/^Número \*/), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

    const health = within(await screen.findByRole('region', { name: '1. Informações de saúde' }));
    const contact = within(screen.getByRole('region', { name: '2. Contato de emergência' }));
    expect(screen.queryByLabelText(/Identidade de gênero/)).toBeNull();
    expect(health.queryByLabelText(/Quais são as alergias/)).toBeNull();
    fireEvent.change(health.getByLabelText(/Tipo sanguíneo/), { target: { value: 'O+' } });
    fireEvent.change(health.getByLabelText(/alergias conhecidas/), { target: { value: 'Sim' } });
    fireEvent.change(health.getByLabelText(/Quais são as alergias/), { target: { value: 'Alergia a látex' } });
    fireEvent.change(health.getByLabelText(/Condições de saúde/), { target: { value: 'Asma' } });

    fireEvent.change(contact.getByLabelText(/Nome e sobrenome/), { target: { value: 'Joana' } });
    fireEvent.change(contact.getByLabelText(/Telefone do contato/), { target: { value: '81999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
    expect(await contact.findAllByRole('alert')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByLabelText(/Identidade de gênero/)).toHaveValue('Mulher');
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await screen.findByRole('heading', { level: 1, name: 'Dados específicos' });
    expect(screen.getByLabelText(/Quais são as alergias/)).toHaveValue('Alergia a látex');
    expect(screen.getByLabelText(/Telefone do contato/)).toHaveValue('(81) 999');

    fireEvent.change(screen.getByLabelText(/Nome e sobrenome/), { target: { value: 'Joana Silva' } });
    fireEvent.change(screen.getByLabelText(/Telefone do contato/), { target: { value: '8188887777' } });
    fireEvent.change(screen.getByLabelText(/Relação com o paciente/), { target: { value: 'Irmão/irmã' } });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
    const reviewContact = within(await screen.findByRole('region', { name: 'Contato de emergência' }));
    for (const value of ['Joana Silva', '(81) 8888-7777', 'Irmão/irmã']) {
      expect(reviewContact.getByText(value)).toBeInTheDocument();
    }
    const reviewHealth = within(screen.getByRole('region', { name: 'Informações de saúde' }));
    for (const value of ['O+', 'Alergia a látex', 'Asma']) {
      expect(reviewHealth.getByText(value)).toBeInTheDocument();
    }
    expect(within(screen.getByRole('region', { name: 'Dados pessoais' })).getByText('Parda')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByLabelText(/Telefone do contato/)).toHaveValue('(81) 8888-7777');
    fireEvent.change(screen.getByLabelText(/alergias conhecidas/), { target: { value: 'Não' } });
    expect(screen.queryByLabelText(/Quais são as alergias/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Telefone do contato/), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '4. Revisão' }));
    await screen.findByText(/Informe o telefone do contato/);
    expect(screen.getByRole('heading', { level: 1, name: 'Dados específicos' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Telefone do contato/), { target: { value: '8188887777' } });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
    await screen.findByRole('heading', { level: 1, name: 'Revise as informações' });
    expect(screen.queryByText('Alergia a látex')).toBeNull();
  });

  it('formata telefone fixo e celular durante a digitação e a colagem', () => {
    openRegistration(); startPatient();
    const phone = screen.getByLabelText(/Telefone/) as HTMLInputElement;
    for (const digit of '81999999999') {
      fireEvent.input(phone, { target: { value: phone.value + digit } });
    }
    expect(phone).toHaveValue('(81) 99999-9999');
    for (const [value, formatted] of [
      ['8133334444', '(81) 3333-4444'],
      ['(81) 3333-4444', '(81) 3333-4444'],
      ['a819876543210', '(81) 98765-4321'],
      ['(81) 98765-4321', '(81) 98765-4321'],
    ]) {
      fireEvent.input(phone, { inputType: 'insertFromPaste', target: { value } });
      expect(phone).toHaveValue(formatted);
    }
    fireEvent.input(phone, { target: { value: '(81) ' } });
    expect(phone).toHaveValue('(81');
    fireEvent.input(phone, { target: { value: '(8' } });
    expect(phone).toHaveValue('(8');
  });

  it('formata o Cartão SUS durante a digitação e a colagem com ou sem espaços', () => {
    openRegistration(); startPatient();
    const cns = screen.getByLabelText(/Cartão SUS/) as HTMLInputElement;
    for (const digit of '123456789012345') {
      fireEvent.input(cns, { target: { value: cns.value + digit } });
    }
    expect(cns).toHaveValue('123 4567 8901 2345');
    for (const value of ['012345678901234', '012 3456 7890 1234', 'a0123456789012345']) {
      fireEvent.input(cns, { inputType: 'insertFromPaste', target: { value } });
      expect(cns).toHaveValue('012 3456 7890 1234');
    }
  });

  it('formata o CPF durante digitação e colagem', () => {
    openRegistration(); startPatient();
    const cpf = screen.getByLabelText(/CPF/);
    for (const value of '12345678900') {
      fireEvent.input(cpf, { target: { value: (cpf as HTMLInputElement).value + value } });
    }
    expect(cpf).toHaveValue('123.456.789-00');
    for (const value of ['01234567890', '012.345.678-90', 'abc0123456789012']) {
      fireEvent.input(cpf, { inputType: 'insertFromPaste', target: { value } });
      expect(cpf).toHaveValue('012.345.678-90');
    }
  });

  it('ignora respostas antigas e preserva a rua digitada durante a consulta', async () => {
    const requests: Array<(response: Response) => void> = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => requests.push(resolve))));
    openRegistration(); startPatient();
    const cep = screen.getByLabelText(/CEP/);
    const street = screen.getByLabelText(/^Rua/);
    fireEvent.change(cep, { target: { value: '50000001' } });
    fireEvent.change(cep, { target: { value: '50000002' } });
    await act(async () => requests[1](addressResponse({ logradouro: 'Rua atual' })));
    await act(async () => requests[0](addressResponse({ logradouro: 'Rua antiga' })));
    expect(street).toHaveValue('Rua atual');
    fireEvent.change(cep, { target: { value: '50000003' } });
    fireEvent.change(street, { target: { value: 'Rua digitada' } });
    await act(async () => requests[2](addressResponse({ logradouro: 'Outra rua' })));
    expect(street).toHaveValue('Rua digitada');
  });

  it('avisa quando o CEP não é encontrado ou a conexão falha e aceita o endereço manual', async () => {
    const fetchAddress = vi.fn()
      .mockResolvedValueOnce(addressResponse({ erro: 'true' }))
      .mockRejectedValueOnce(new TypeError('Falha de conexão'));
    vi.stubGlobal('fetch', fetchAddress);
    openRegistration(); startPatient(); fillBasicData();
    fireEvent.change(screen.getByLabelText(/Cartão SUS/), { target: { value: '123 4567 8901 2345' } });
    const cep = screen.getByLabelText(/CEP/);
    fireEvent.change(cep, { target: { value: '9999999' } });
    expect(cep).toHaveValue('99999-99');
    expect(fetchAddress).not.toHaveBeenCalled();
    fireEvent.change(cep, { target: { value: '99999999' } });
    await screen.findByText(/CEP não encontrado/);
    fireEvent.change(screen.getByLabelText(/^Rua/), { target: { value: 'Rua digitada' } });
    fireEvent.change(screen.getByLabelText(/^Número \*/), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/Complemento/), { target: { value: 'Bloco A' } });
    fireEvent.change(cep, { target: { value: '50000-000' } });
    await screen.findByText(/Não foi possível consultar o CEP/);
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await screen.findByRole('heading', { level: 1, name: 'Dados específicos' });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
    await screen.findByRole('heading', { level: 1, name: 'Revise as informações' });
    for (const value of ['Rua digitada', '12', 'Bloco A']) expect(screen.getByText(value)).toBeInTheDocument();
    expect(screen.getByText('123 4567 8901 2345')).toBeInTheDocument();
  });

  it.each(['profissional de saúde', 'estudante / estagiário'])(
    'mantém endereço CEP e dados específicos na revisão para %s', async profile => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(addressResponse({ logradouro: 'Rua das Flores' })));
      openRegistration();
      fireEvent.click(screen.getByRole('button', { name: 'Equipe e instituições' }));
      fireEvent.click(screen.getByRole('button', { name: `Selecionar ${profile}` }));
      fillBasicData();
      fireEvent.change(screen.getByLabelText(/Telefone/), { target: { value: '81999999999' } });
      expect(screen.getByLabelText(/Telefone/)).toHaveValue('(81) 99999-9999');
      expect(screen.getByLabelText(/CEP/)).toBeInTheDocument();
      expect(screen.queryByLabelText(/Cartão SUS/)).toBeNull();
      fillAddress();
      fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
      await screen.findByRole('heading', { level: 1, name: 'Dados específicos' });
      expect(screen.queryByText('Contato de emergência')).toBeNull();
      expect(screen.queryByLabelText(/Tipo sanguíneo/)).toBeNull();
      if (profile === 'profissional de saúde') {
        fireEvent.change(screen.getByLabelText(/Conselho profissional/), { target: { value: 'COREN' } });
        fireEvent.change(screen.getByLabelText(/Número de registro profissional/), { target: { value: '123456-PE' } });
      } else {
        fireEvent.change(screen.getByLabelText(/Instituição de ensino/), { target: { value: 'UFPE' } });
        fireEvent.change(screen.getByLabelText(/^Curso/), { target: { value: 'Enfermagem' } });
        fireEvent.change(screen.getByLabelText(/Matrícula acadêmica/), { target: { value: '20260001' } });
        const period = screen.getByLabelText(/Período/);
        expect(period).toHaveAttribute('list', 'registration-studentPeriod-options');
        expect(document.querySelectorAll('#registration-studentPeriod-options option')).toHaveLength(10);
        expect(screen.getByLabelText(/Supervisor responsável/)).toHaveAttribute('placeholder', 'Ex.: Dra. Ana Souza');
        expect(screen.getByLabelText(/Carga horária semanal/)).toHaveAttribute('placeholder', 'Ex.: 20h');
        fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
        expect(await screen.findByText('Selecione um período entre 1º e 10º.')).toBeInTheDocument();
        expect(screen.getByText('Informe o supervisor responsável.')).toBeInTheDocument();
        fireEvent.change(period, { target: { value: '3º' } });
        fireEvent.change(screen.getByLabelText(/Supervisor responsável/), { target: { value: 'Dra. Ana Souza' } });
        fireEvent.change(screen.getByLabelText(/Carga horária semanal/), { target: { value: '20h' } });
      }
      fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
      expect(await screen.findByText('Rua das Flores')).toBeInTheDocument();
      expect(screen.getByText('10')).toBeInTheDocument();
      if (profile === 'profissional de saúde') expect(screen.getByText('COREN')).toBeInTheDocument();
      else {
        expect(screen.getByText('UFPE')).toBeInTheDocument();
        expect(screen.getByText('3º')).toBeInTheDocument();
        expect(screen.getByText('Dra. Ana Souza')).toBeInTheDocument();
        expect(screen.getByText('20h')).toBeInTheDocument();
      }
    },
  );

  it('envia os novos dados acadêmicos do estudante para a API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(addressResponse({ logradouro: 'Rua das Flores' })));
    const registrationSpy = vi.spyOn(apiClient, 'registrationControllerRegister').mockResolvedValue({
      status: 201,
      headers: new Headers(),
      data: { isActive: false, role: 'USER', requestedRole: 'ESTUDANTE' },
    } as never);

    openRegistration();
    fireEvent.click(screen.getByRole('button', { name: 'Equipe e instituições' }));
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar estudante / estagiário' }));
    fillBasicData();
    fillAddress();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await screen.findByRole('heading', { level: 2, name: 'Dados acadêmicos' });
    fireEvent.change(screen.getByLabelText(/Instituição de ensino/), { target: { value: 'UFPE' } });
    fireEvent.change(screen.getByLabelText(/^Curso/), { target: { value: 'Enfermagem' } });
    fireEvent.change(screen.getByLabelText(/Matrícula acadêmica/), { target: { value: '20260001' } });
    fireEvent.change(screen.getByLabelText(/Período/), { target: { value: '3º' } });
    fireEvent.change(screen.getByLabelText(/Supervisor responsável/), { target: { value: 'Dra. Ana Souza' } });
    fireEvent.change(screen.getByLabelText(/Carga horária semanal/), { target: { value: '20h' } });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
    await screen.findByRole('heading', { level: 1, name: 'Revise as informações' });

    fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'uma-senha-segura-123' } });
    fireEvent.change(screen.getByLabelText(/Confirme a senha/), { target: { value: 'uma-senha-segura-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitação' }));
    await screen.findByRole('heading', { level: 1, name: 'Solicitação enviada!' });
    expect(registrationSpy).toHaveBeenCalledWith(expect.objectContaining({
      profile: 'ESTUDANTE',
      studentInstitution: 'UFPE',
      studentCourse: 'Enfermagem',
      studentRegistration: '20260001',
      studentPeriod: '3º',
      studentSupervisor: 'Dra. Ana Souza',
      studentWeeklyHours: '20h',
    }));
  });

  it('valida dados funcionais e cadastra profissional administrativo via API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(addressResponse({ logradouro: 'Rua das Flores' })));
    const createAdminSpy = vi.spyOn(apiClient, 'registrationControllerRegister').mockResolvedValue({
      status: 201,
      headers: new Headers(),
      data: {
        isActive: false,
        role: 'USER',
        requestedRole: 'ADMINISTRATIVO',
      },
    }as never);

    openRegistration();
    fireEvent.click(screen.getByRole('button', { name: 'Equipe e instituições' }));
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar profissional administrativo' }));
    fillBasicData();
    fillAddress();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

    await screen.findByRole('heading', { level: 2, name: /Dados funcionais/ });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
    expect(await screen.findByText('Selecione o setor de atuação.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Setor de atuação/), { target: { value: 'FINANCEIRO' } });
    fireEvent.change(screen.getByLabelText(/Cargo \/ Função/), { target: { value: 'Analista Administrativo' } });
    fireEvent.change(screen.getByLabelText(/Matrícula institucional/), { target: { value: 'ADM-0101' } });
    fireEvent.change(screen.getByLabelText(/Turno de trabalho/), { target: { value: 'MANHA' } });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));

    await screen.findByRole('heading', { level: 1, name: 'Revise as informações' });
    expect(screen.getByText('Rua das Flores')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('Financeiro')).toBeInTheDocument();
    expect(screen.getByText('Analista Administrativo')).toBeInTheDocument();
    expect(screen.getByText('ADM-0101')).toBeInTheDocument();
    expect(screen.getByText('Manhã')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'uma-senha-segura-123' } });
    fireEvent.change(screen.getByLabelText(/Confirme a senha/), { target: { value: 'uma-senha-segura-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitação' }));
    await screen.findByRole('heading', { level: 1, name: 'Solicitação enviada!' });
    expect(screen.getByText(/após aprovação de um Administrador/)).toBeInTheDocument();
    expect(createAdminSpy).toHaveBeenCalledWith(expect.objectContaining({
      profile: 'ADMINISTRATIVO',
      name: 'Maria Silva',
      cpf: '52998224725',
      birthDate: '2000-01-15',
      phone: '(81) 99999-9999',
      email: 'maria@example.com',
      postalCode: '50000000',
      street: 'Rua das Flores',
      houseNumber: '10',
      adminSector: 'FINANCEIRO',
      adminRoleTitle: 'Analista Administrativo',
      adminRegistration: 'ADM-0101',
      adminShift: 'MANHA',
      password: 'uma-senha-segura-123',
    }));
  });

  it('valida os dados específicos e cadastra clínica por meio da API', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(addressResponse({ logradouro: 'Av. Recife' })));
      const createClinicSpy = vi.spyOn(apiClient, 'registrationControllerRegister').mockResolvedValue({
        status: 201,
        headers: new Headers(),
        data: { isActive: false, role: 'USER', requestedRole: 'CLINICA' },
      } as never);

      openRegistration();
      fireEvent.click(screen.getByRole('button', { name: 'Equipe e instituições' }));
      fireEvent.click(screen.getByRole('button', { name: 'Selecionar clínica' }));
      fireEvent.change(screen.getByLabelText(/Razão social/), { target: { value: 'Clínica Saúde Recife LTDA' } });
      fireEvent.change(screen.getByLabelText(/Telefone/), { target: { value: '8133334444' } });
      fireEvent.change(screen.getByLabelText(/E-mail/), { target: { value: 'CONTATO@CLINICASAUDE.COM.BR' } });
      fillAddress();
      fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

      await screen.findByRole('heading', { name: 'Dados específicos da clínica' });
      fireEvent.change(screen.getByLabelText(/Nome fantasia/), { target: { value: 'Clínica Saúde' } });
      const cnpj = screen.getByLabelText(/^CNPJ/);
      fireEvent.change(cnpj, { target: { value: '11222333000180' } });
      fireEvent.change(screen.getByLabelText(/Tipo de estabelecimento/), { target: { value: 'CLINICA_MEDICA' } });
      fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));
      expect(await screen.findByText('Informe um CNPJ válido com 14 dígitos.')).toBeInTheDocument();

      fireEvent.change(cnpj, { target: { value: '11222333000181' } });
      fireEvent.click(screen.getByRole('button', { name: 'Revisar dados' }));

      expect(await screen.findByText('11.222.333/0001-81')).toBeInTheDocument();
      expect(screen.getByText('Clínica médica')).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'uma-senha-segura-123' } });
      fireEvent.change(screen.getByLabelText(/Confirme a senha/), { target: { value: 'uma-senha-segura-123' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitação' }));
      await screen.findByRole('heading', { level: 1, name: 'Solicitação enviada!' });
      expect(createClinicSpy).toHaveBeenCalledWith(expect.objectContaining({
        profile: 'CLINICA',
        name: 'Clínica Saúde Recife LTDA',
        clinicTradeName: 'Clínica Saúde',
        clinicCnpj: '11222333000181',
        clinicFacilityType: 'CLINICA_MEDICA',
        phone: '(81) 3333-4444',
        email: 'contato@clinicasaude.com.br',
        postalCode: '50000000',
        street: 'Rua das Flores',
        houseNumber: '10',
        password: 'uma-senha-segura-123',
      }));
    });

  it('rejeita formatos inválidos e datas futuras, permitindo omitir respostas opcionais', () => {
    const valid = { ...emptyBasicData, name: 'Maria Silva', cpf: '12345678900', birthDate: '2000-01-15', phone: '81999999999', email: 'maria@example.com', address: 'Rua das Flores, Recife' };
    expect(basicDataSchema.safeParse(valid).success).toBe(true);
    for (const invalid of [{ cpf: '123' }, { phone: 'abc81999999999' }, { email: 'invalido' }, { birthDate: '2999-01-01' }, { birthDate: '2001-02-30' }, { name: '   ' }]) {
      expect(basicDataSchema.safeParse({ ...valid, ...invalid }).success).toBe(false);
    }
  });
});
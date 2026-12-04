/**
 * Cobre `UsersListTable` (fatia B — Usuários), que passou a concentrar a
 * lógica antes espalhada em `UsersTab` (removido — sem lógica própria após a
 * reescrita para o vocabulário do console admin). Mantido neste caminho de
 * arquivo por instrução explícita ("reescreva o teste para o fluxo novo em
 * vez de deletar"); o antigo suite testava um fluxo B2B/B2C que não existe
 * mais no componente atual.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, userEvent, waitFor } from '../../utils';
import { UsersListTable } from '@/components/admin/UsersListTable';
import { supabase } from '@/integrations/supabase/client';
import type { Access } from '@/experiences/access';

const mockUseAuth = vi.fn();
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/components/admin/UserSupportPanel', () => ({
  UserSupportPanel: () => null,
}));

vi.mock('@/services/admin/logAction', () => ({
  logAdminAction: vi.fn(),
}));

const IES_LIST = [{ id: 'ies-1', nome: 'IES Exemplo' }];

const SAMPLE_USERS = [
  { id: 'u-1', nome: 'Ana Aluna', email: 'ana@exemplo.com', id_ies: 'ies-1', semestre: 3, status: 'ativo', ies: { nome: 'IES Exemplo' } },
  { id: 'u-2', nome: 'Gustavo Gestor', email: 'gustavo@exemplo.com', id_ies: 'ies-1', semestre: null, status: 'ativo', ies: { nome: 'IES Exemplo' } },
  { id: 'u-3', nome: 'Iris Inativa', email: 'iris@exemplo.com', id_ies: 'ies-1', semestre: 12, status: 'inativo', ies: { nome: 'IES Exemplo' } },
];

const SAMPLE_ROLES = [{ user_id: 'u-2', role: 'gestor' }];

const ADMIN_ACCESS: Access = { roles: ['admin'], experiences: ['admin'], capabilities: ['users.manage', 'impersonate'] };
const SUPPORT_ACCESS: Access = { roles: ['atendimento'], experiences: ['atendimento'], capabilities: ['users.support'] };

/** Builder encadeável mínimo: cada método devolve o próprio objeto (thenable),
 * então `await query.a().b().c()` resolve para `result` independente de qual
 * método foi chamado por último — espelha o builder real do supabase-js. */
function makeQueryBuilder(result: unknown) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'neq', 'or', 'order', 'range', 'in', 'delete', 'insert', 'update']) {
    builder[method] = vi.fn(() => builder);
  }
  builder.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

function mockSupabaseTables() {
  vi.mocked(supabase.from).mockImplementation((table: string) => {
    if (table === 'users') {
      return makeQueryBuilder({ data: SAMPLE_USERS, count: SAMPLE_USERS.length, error: null }) as never;
    }
    if (table === 'user_roles') {
      return makeQueryBuilder({ data: SAMPLE_ROLES, count: SAMPLE_ROLES.length, error: null }) as never;
    }
    return makeQueryBuilder({ data: [], count: 0, error: null }) as never;
  });
}

describe('UsersListTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabaseTables();
    mockUseAuth.mockReturnValue({ startImpersonation: vi.fn(), access: ADMIN_ACCESS });
  });

  it('carrega e exibe os usuários com a coluna de seleção quando pode gerenciar', async () => {
    render(<UsersListTable iesList={IES_LIST} canManage canEdit canSupport={false} onOpenBulkEmail={vi.fn()} />);

    expect(await screen.findByText('Ana Aluna')).toBeInTheDocument();
    expect(screen.getByText('Gustavo Gestor')).toBeInTheDocument();
    expect(screen.getByLabelText('Selecionar todos')).toBeInTheDocument();
  });

  it('esconde seleção em massa e ações de gestão para o Atendimento (canManage=false), mas permite abrir o painel de suporte', async () => {
    mockUseAuth.mockReturnValue({ startImpersonation: vi.fn(), access: SUPPORT_ACCESS });
    render(<UsersListTable iesList={IES_LIST} canManage={false} canEdit={false} canSupport onOpenBulkEmail={vi.fn()} />);

    await screen.findByText('Ana Aluna');
    expect(screen.queryByLabelText('Selecionar todos')).not.toBeInTheDocument();

    // Sem canManage nem impersonate, não sobra nenhum item de gestão — o menu
    // "Mais ações" nem é renderizado (evita menu vazio); o botão "Ver
    // detalhes" (painel de suporte) continua disponível via canSupport.
    expect(screen.queryByRole('button', { name: 'Mais ações' })).not.toBeInTheDocument();

    const supportButtons = screen.getAllByTitle('Ver detalhes');
    expect(supportButtons.length).toBeGreaterThan(0);
    await userEvent.click(supportButtons[0]);
  });

  // Fase 7 ("inativar, não excluir"): a tela não exclui mais ninguém.
  it('exige a palavra INATIVAR para inativar um usuário ativo, e não oferece exclusão', async () => {
    render(<UsersListTable iesList={IES_LIST} canManage canEdit canSupport={false} onOpenBulkEmail={vi.fn()} />);

    await screen.findByText('Ana Aluna');
    await userEvent.click(screen.getAllByRole('button', { name: 'Mais ações' })[0]);
    expect(screen.queryByText(/Remover Usuário|Excluir/)).not.toBeInTheDocument();
    expect(screen.queryByText('Reativar usuário')).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('Inativar usuário'));

    const confirmButton = await screen.findByRole('button', { name: 'Inativar' });
    expect(confirmButton).toBeDisabled();

    await userEvent.type(screen.getByPlaceholderText('INATIVAR'), 'INATIVAR');
    await waitFor(() => expect(confirmButton).toBeEnabled());
  });

  it('usuário inativo tem selo e a opção Reativar (sem Inativar de novo)', async () => {
    render(<UsersListTable iesList={IES_LIST} canManage canEdit canSupport={false} onOpenBulkEmail={vi.fn()} />);

    await screen.findByText('Iris Inativa');
    expect(screen.getAllByTestId('tag-inativo')).toHaveLength(1);
    await userEvent.click(screen.getAllByRole('button', { name: 'Mais ações' })[2]);
    expect(screen.getByText('Reativar usuário')).toBeInTheDocument();
    expect(screen.getByText('Anonimizar (irreversível)')).toBeInTheDocument();
    expect(screen.queryByText('Inativar usuário')).not.toBeInTheDocument();
  });

  it('mostra "Acessar como Gestor" para usuário com role gestor quando pode impersonar', async () => {
    render(<UsersListTable iesList={IES_LIST} canManage canEdit canSupport={false} onOpenBulkEmail={vi.fn()} />);

    await screen.findByText('Gustavo Gestor');
    await userEvent.click(screen.getAllByRole('button', { name: 'Mais ações' })[1]);
    expect(screen.getByText('Acessar como Gestor')).toBeInTheDocument();
  });

  it('não mostra "Acessar como Gestor" para aluno sem essa role', async () => {
    render(<UsersListTable iesList={IES_LIST} canManage canEdit canSupport={false} onOpenBulkEmail={vi.fn()} />);

    await screen.findByText('Ana Aluna');
    await userEvent.click(screen.getAllByRole('button', { name: 'Mais ações' })[0]);
    expect(screen.queryByText('Acessar como Gestor')).not.toBeInTheDocument();
  });
});

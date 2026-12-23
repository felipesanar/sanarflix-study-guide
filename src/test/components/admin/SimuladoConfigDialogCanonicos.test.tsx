/** Criação por tipo (vinculado, especial) e modo de TRI na edição de aplicação. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { render } from '../../utils';
import SimuladoConfigDialog from '@/components/admin/simulados/SimuladoConfigDialog';
import type { IES, Simulado } from '@/components/admin/simulados/ProvasTab';

const api = vi.hoisted(() => ({
  listarCanonicos: vi.fn(),
  listarQuestoesCanonicas: vi.fn(),
  criarSimuladoVinculado: vi.fn(),
  definirModoTri: vi.fn(),
  updateSimulado: vi.fn(),
  lerPlanilha: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() } } }));
vi.mock('@/services/admin/canonicos', () => ({
  listarCanonicos: api.listarCanonicos,
  listarQuestoesCanonicas: api.listarQuestoesCanonicas,
  criarSimuladoVinculado: api.criarSimuladoVinculado,
  definirModoTri: api.definirModoTri,
  mensagemErroCanonico: (e: Error) => e.message,
}));
vi.mock('@/components/admin/simulados/planilhaQuestoes', async (original) => ({
  ...(await original<typeof import('@/components/admin/simulados/planilhaQuestoes')>()),
  lerPlanilhaQuestoes: api.lerPlanilha,
}));
vi.mock('@/services/admin/simulados', () => ({
  updateSimulado: api.updateSimulado,
  setSimuladoType: vi.fn(),
  checkSimuladoDeletable: vi.fn().mockResolvedValue({ deletable: false, alunos: 1, respostas: 1, filhos: 0, tri_alunos: 0, tri_ies: 0 }),
  deleteSimulado: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

const IES_LIST: IES[] = [{ id: 'ies-1', nome: 'Faculdade Alpha' }];

const canonico = (over: Record<string, unknown> = {}) => ({
  id: 'can-1',
  codigo: 'H',
  ano: 2026,
  nome_interno: 'Simulado H 2026',
  descricao: null,
  angoff_questoes: 2,
  status: 'publicado',
  questoes: 2,
  ...over,
});

const questao = (numero: number, enunciado: string) => ({
  id: `q${numero}`,
  numero,
  enunciado,
  alternativa_a: `Alfa ${numero}`,
  alternativa_b: `Beta ${numero}`,
  alternativa_c: `Gama ${numero}`,
  alternativa_d: `Delta ${numero}`,
  alternativa_e: null,
  correta: 'A',
});

const Q1 = 'Paciente com dispneia progressiva há três meses. Qual o exame inicial?';
const Q2 = 'Lactente com febre alta e irritabilidade há um dia. Qual a conduta?';

beforeEach(() => {
  // O Radix Select chama isto ao abrir e o jsdom não implementa.
  Element.prototype.scrollIntoView = vi.fn();
  vi.clearAllMocks();
  api.listarCanonicos.mockResolvedValue([canonico()]);
  api.listarQuestoesCanonicas.mockResolvedValue([questao(1, Q1), questao(2, Q2)]);
  api.criarSimuladoVinculado.mockResolvedValue('novo');
});

const abrir = (props: Partial<React.ComponentProps<typeof SimuladoConfigDialog>> = {}) =>
  render(
    <SimuladoConfigDialog open onOpenChange={vi.fn()} mode="create" simulado={undefined} iesList={IES_LIST} onSaved={vi.fn()} {...props} />,
  );

/** Radix Select no jsdom: abre pelo teclado e clica na opção. */
async function escolher(rotulo: RegExp, opcao: RegExp) {
  fireEvent.keyDown(screen.getByRole('combobox', { name: rotulo }), { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: opcao }));
  // O Select devolve o foco num timer; sem esperar, ele fecharia o popover aberto em seguida.
  await waitFor(() => expect(screen.getByRole('combobox', { name: rotulo })).toHaveFocus());
}

async function preencherComum() {
  fireEvent.change(screen.getByLabelText(/^Nome/), { target: { value: 'Simulado da Alpha' } });
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
  const rotuloIes = await screen.findByText('Faculdade Alpha');
  fireEvent.click(rotuloIes.querySelector('[role="checkbox"]')!);
  await escolher(/Tipo do simulado/, /ENAMED/i);
  await escolher(/Modalidade/, /Online/i);
}

const salvar = () => screen.getByRole('button', { name: 'Salvar simulado' });

describe('SimuladoConfigDialog — tipos de criação', () => {
  it('começa perguntando o tipo', () => {
    abrir();
    expect(screen.getByText('Que tipo de simulado?')).toBeInTheDocument();
    for (const nome of [/^Canônico/, /^Vinculado/, /^Especial/, /^Avulso/]) {
      expect(screen.getByRole('button', { name: nome })).toBeInTheDocument();
    }
  });

  it('vinculado: cria pela RPC, na ordem do canônico e com Angoff', async () => {
    abrir();
    fireEvent.click(screen.getByRole('button', { name: /^Vinculado/ }));
    await waitFor(() => expect(api.listarCanonicos).toHaveBeenCalled());
    await escolher(/Simulado canônico/, /H\/2026/);
    await preencherComum();

    await waitFor(() => expect(salvar()).toBeEnabled());
    fireEvent.click(salvar());

    await waitFor(() => expect(api.criarSimuladoVinculado).toHaveBeenCalledTimes(1));
    expect(api.criarSimuladoVinculado.mock.calls[0][0]).toMatchObject({
      canonicoId: 'can-1',
      nome: 'Simulado da Alpha',
      iesIds: ['ies-1'],
      modalidade: 'online',
      modoTri: 'angoff',
      mapa: null,
    });
  });

  it('especial: só libera o salvamento com a planilha casada e envia o mapa', async () => {
    const linha = (numero: number, enunciado: string, origem: number) => ({
      ...questao(origem, enunciado),
      ordem: numero,
      numero_questao: numero,
    });
    api.lerPlanilha.mockResolvedValue({
      questoes: [linha(1, Q2, 2), linha(2, Q1, 1)],
      imageStats: { totalMedia: 0, matchedEnunciado: 0, matchedEnunciado2: 0, matchedComentario: 0 },
      imageColCandidates: { enunciado: [], comentario: [] },
    });

    abrir();
    fireEvent.click(screen.getByRole('button', { name: /^Especial/ }));
    await waitFor(() => expect(api.listarCanonicos).toHaveBeenCalled());
    await escolher(/Simulado canônico/, /H\/2026/);
    await preencherComum();
    expect(salvar()).toBeDisabled();

    const arquivo = await screen.findByLabelText('Planilha da prova da IES (.xlsx) *');
    fireEvent.change(arquivo, { target: { files: [new File(['x'], 'prova.xlsx')] } });
    expect(await screen.findByText(/2 de 2 questões casadas/)).toBeInTheDocument();

    await waitFor(() => expect(salvar()).toBeEnabled());
    fireEvent.click(salvar());
    await waitFor(() => expect(api.criarSimuladoVinculado).toHaveBeenCalledTimes(1));
    expect(api.criarSimuladoVinculado.mock.calls[0][0].mapa).toEqual([
      { numero_aplicacao: 1, numero_canonico: 2 },
      { numero_aplicacao: 2, numero_canonico: 1 },
    ]);
  });

  it('canônico sem Angoff: o padrão vira "Sem Angoff" e a opção com Angoff fica indisponível', async () => {
    api.listarCanonicos.mockResolvedValue([canonico({ angoff_questoes: null })]);
    abrir();
    fireEvent.click(screen.getByRole('button', { name: /^Vinculado/ }));
    await waitFor(() => expect(api.listarCanonicos).toHaveBeenCalled());
    await escolher(/Simulado canônico/, /H\/2026/);
    expect(screen.getByRole('combobox', { name: 'TRI' })).toHaveTextContent('Sem Angoff (escala atual)');
    expect(screen.getByText('Este canônico não tem Angoff.')).toBeInTheDocument();
  });
});

describe('SimuladoConfigDialog — edição de aplicação', () => {
  const simulado: Simulado = {
    id: 'sim-1',
    tipo: 'simulado_enamed',
    nome: 'Aplicação Alpha',
    descricao: null,
    data_liberacao: '2026-01-10T13:00:00.000Z',
    data_encerramento: '2027-12-20T13:00:00.000Z',
    duracao_minutos: 180,
    status: 'ativo',
    statusDb: 'ativo',
    created_at: '2026-12-23T00:00:00.000Z',
    ies_ids: ['ies-1'],
    questoes_count: 2,
    liberacao_desempenho: 'imediato',
    data_liberacao_desempenho: null,
    modalidade: 'online',
    data_realizacao: null,
    canonico_id: 'can-1',
    modo_tri: 'angoff',
  };

  it('só chama a troca de modo quando ele muda', async () => {
    abrir({ mode: 'edit', simulado });
    await screen.findByText(/Aplicação do canônico/);
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar simulado' }));
    await waitFor(() => expect(api.updateSimulado).toHaveBeenCalledTimes(1));
    expect(api.definirModoTri).not.toHaveBeenCalled();
  });

  it('se o banco recusar o modo, o resto não é salvo', async () => {
    api.definirModoTri.mockRejectedValue(new Error('Já há resultado de TRI.'));
    abrir({ mode: 'edit', simulado });
    await screen.findByText(/Aplicação do canônico/);
    await escolher(/^TRI$/, /Não aplicar/);
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar simulado' }));
    await waitFor(() => expect(api.definirModoTri).toHaveBeenCalledWith('sim-1', 'nenhum'));
    expect(api.updateSimulado).not.toHaveBeenCalled();
  });
});

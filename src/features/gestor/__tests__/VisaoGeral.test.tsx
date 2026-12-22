import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, userEvent, within } from '@/test/utils';
import VisaoGeralRoute from '@/features/gestor/routes/VisaoGeral';
import { BlocoGestor } from '@/features/gestor/components/BlocoGestor';
import {
  useAluno,
  useAlunos,
  useDiagnostico,
  useDiagnosticoTemas,
  useGestorContexto,
  useProvaOficial,
  useVisaoGeral,
} from '@/features/gestor/api/queries';
import { useFiltrosGestor } from '@/features/gestor/hooks/useFiltrosGestor';
import { metaFake, visaoGeralFake } from './fixtures/visaoGeral';

vi.mock('@/features/gestor/api/queries', () => ({
  useVisaoGeral: vi.fn(),
  // `DrawerMovimento` busca a lista completa (todas as páginas) por este hook.
  useAlunosExportacao: vi.fn(() => ({ data: undefined, meta: null, isLoading: false, isError: false, refetch: () => {} })),
  useAlunos: vi.fn(),
  useDiagnostico: vi.fn(),
  useDiagnosticoTemas: vi.fn(),
  useAluno: vi.fn(),
  useAlunoContato: vi.fn(() => ({ data: undefined, meta: null, isLoading: false, isError: false, refetch: () => {} })),
  useAlunoDesempenhoPorArea: vi.fn(() => ({ data: [], isLoading: false, isError: false, refetch: () => {} })),
  // Consumido por `AcoesRecorte` (rodapé de ações do `DrawerTemas`): é o
  // servidor que decide `podeExportar`, nunca uma role lida no cliente.
  useGestorContexto: vi.fn(),
  // Task 4 — bloco dedicado da prova oficial ENAMED. Default "sem prova
  // nenhuma no recorte", para não quebrar todo teste existente que não
  // conhece este hook: seu default renderiza zero `BlocoProvaOficial` e não
  // acrescenta nenhum marco ★ ao gráfico.
  useProvaOficial: vi.fn(() => ({
    data: { provas: [], idsProvasOficiais: [] },
    meta: null,
    isLoading: false,
    isError: false,
    refetch: () => {},
  })),
  // Task 5 — selo "★ Prova oficial", chamado por `DrawerAluno` (real, montado
  // pela tabela de alunos desta rota). Default "sem prova".
  useEhProvaOficial: vi.fn(() => () => false),
}));

// Controlável por teste (achados 2 e 4 da revisão de 04/08): precisamos
// simular `iesId: null`, o estado real da URL antes de `SidebarIes` semear
// `?ies` — o valor fixo anterior nunca exercitava esse caminho.
vi.mock('@/features/gestor/hooks/useFiltrosGestor', () => ({
  useFiltrosGestor: vi.fn(),
}));

vi.mock('@/features/gestor/components/FiltroSemestre', () => ({
  FiltroSemestre: () => <div data-testid="filtro-semestre" />,
}));

/**
 * `TabelaAlunos` (renderizada de verdade por esta rota) passou a ler
 * `useAuth().user?.id` (spec de motion §22 — prefetch no hover de linha).
 * `useAuth` real lança fora de um `<AuthProvider>` — `@/test/utils`'s
 * `MockAuthProvider` é só um passthrough — então precisa do mesmo mock que
 * `TabelaAlunos.test.tsx`/`Direcionadores.test.tsx` já usam.
 */
// `CascataDiagnostico` (Onda 2/B5, 09/08) lê `AuthContext` (o objeto de
// contexto em si, via `useContext`, não só o hook `useAuth`) para resolver o
// `userId` do prefetch sem exigir provider — precisa do Context REAL aqui,
// não só de uma função mockada, senão `useContext(undefined)` lança.
vi.mock('@/contexts/AuthContext', async () => {
  const real = await vi.importActual<typeof import('@/contexts/AuthContext')>('@/contexts/AuthContext');
  return {
    ...real,
    useAuth: () => ({ user: { id: 'test-user-id' } }),
  };
});

// `AcoesRecorte`/`DrawerTemas` são componentes REAIS nestes testes (só a
// camada de dados é mockada) — para provar que "Exportar recorte" produz um
// efeito observável (achados 1 e 3), espionamos o `toast` chamado pela rota.
const mockToast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mockToast }) }));

const mockUseVisaoGeral = vi.mocked(useVisaoGeral);
const mockUseAlunos = vi.mocked(useAlunos);
const mockUseFiltrosGestor = vi.mocked(useFiltrosGestor);
const mockUseProvaOficial = vi.mocked(useProvaOficial);

const filtrosFake = (overrides: Partial<ReturnType<typeof useFiltrosGestor>> = {}): ReturnType<typeof useFiltrosGestor> => ({
  semestre: '6ano',
  setSemestre: vi.fn(),
  simulados: [],
  setSimulados: vi.fn(),
  iesId: 'ies-1',
  setIesId: vi.fn(),
  ...overrides,
});

function ordemNoDom(ids: string[]) {
  const nos = ids.map((id) => screen.getByTestId(id));
  return nos.every((no, indice) =>
    indice === 0 ? true : Boolean(nos[indice - 1].compareDocumentPosition(no) & Node.DOCUMENT_POSITION_FOLLOWING)
  );
}

describe('rota VisaoGeral', () => {
  beforeEach(() => {
    // "Ver visão detalhada" rola até o bloco com `scrollIntoView` (jsdom não
    // implementa) — mesmo stub de `TabelaQuestoes.test.tsx`/`FiltroSemestre.test.tsx`.
    Element.prototype.scrollIntoView = vi.fn();

    mockToast.mockClear();

    mockUseFiltrosGestor.mockReturnValue(filtrosFake());

    mockUseVisaoGeral.mockReturnValue({
      data: visaoGeralFake,
      meta: metaFake,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useVisaoGeral>);

    mockUseAlunos.mockReturnValue({
      data: { data: [], page: 1, pageSize: 25, total: 0, totalPages: 0 },
      meta: metaFake,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useAlunos>);

    // Reset explícito a cada teste: sem isto, um teste que passa
    // `isError: true` (fix round 1) vazaria para os testes seguintes do
    // arquivo, que não tocam `mockUseProvaOficial` de novo.
    mockUseProvaOficial.mockReturnValue({
      data: { provas: [], idsProvasOficiais: [] },
      meta: null,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useProvaOficial>);

    vi.mocked(useGestorContexto).mockReturnValue({
      // `iesDisponiveis` é obrigatório no contrato real (migration
      // 20260804130200) e `AcoesRecorte` — componente REAL nestes testes —
      // resolve o nome da IES do recorte contra essa lista.
      data: {
        iesAtual: { id: 'ies-1', nome: 'Universidade Teste' },
        iesDisponiveis: [{ id: 'ies-1', nome: 'Universidade Teste' }],
        podeExportar: true,
      },
      meta: metaFake,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGestorContexto>);

    vi.mocked(useDiagnostico).mockReturnValue({
      data: [],
      meta: metaFake,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useDiagnostico>);

    vi.mocked(useDiagnosticoTemas).mockReturnValue({
      data: [],
      meta: metaFake,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useDiagnosticoTemas>);

    vi.mocked(useAluno).mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useAluno>);
  });

  /**
   * A referência PROMOVE o Diagnóstico Curricular para logo abaixo do gráfico
   * protagonista (`<!-- Diagnóstico (promovido) -->`, LIGHT.html:3746), antes da
   * Visão de Alunos (3772) e dos Insights (3792). Ordem é requisito, não
   * preferência: "onde dói?" vem antes de "quem dói?". Este teste codificava a
   * ordem anterior (alunos acima da área) e foi atualizado contra a referência.
   */
  it('monta os blocos na ordem vertical da referência, com o Diagnóstico ACIMA da Visão de Alunos', () => {
    render(<VisaoGeralRoute />);
    expect(
      ordemNoDom([
        'barra-filtros',
        'kpis-visao-geral',
        'grafico-protagonista',
        'bloco-diagnostico',
        'bloco-visao-alunos',
        'bloco-leitura-estrategica',
      ])
    ).toBe(true);
  });

  /**
   * O detalhe micro é o PASSO SEGUINTE, não o rodapé da tela.
   *
   * A Visão Geral responde "como estamos e onde dói" (spec §2.1). A tabela
   * nominal de alunos responde outra pergunta, e vinha montada em toda
   * visita — centenas de linhas penduradas no fim do scroll e uma consulta
   * paginada que ninguém pediu, além de dado nominal de aluno na tela (§7.7)
   * como padrão em vez de escolha.
   */
  it('o detalhe micro não existe até o gestor pedir', () => {
    render(<VisaoGeralRoute />);
    expect(screen.queryByTestId('detalhe-micro')).not.toBeInTheDocument();
    expect(screen.queryByTestId('bloco-tabela-alunos')).not.toBeInTheDocument();
  });

  it('"Ver visão detalhada" monta o detalhe micro depois da Visão de Alunos, e alterna de volta', async () => {
    const user = userEvent.setup();
    render(<VisaoGeralRoute />);
    const cta = screen.getByTestId('link-visao-detalhada');
    expect(cta).toHaveAttribute('aria-expanded', 'false');

    await user.click(cta);

    expect(screen.getByTestId('bloco-tabela-alunos')).toBeInTheDocument();
    expect(cta).toHaveAttribute('aria-expanded', 'true');
    expect(cta).toHaveTextContent('Ocultar visão detalhada');
    // A tabela é EXTENSÃO da Visão de Alunos: entra colada nela e ANTES dos
    // insights, não no fim da página. Quem abre a tabela é o CTA daquele
    // bloco — vê-la surgir depois de um bloco sem relação fazia o clique
    // parecer não ter surtido efeito (decisão de 07/08, diverge da §4.8).
    expect(
      ordemNoDom(['bloco-visao-alunos', 'bloco-tabela-alunos', 'bloco-leitura-estrategica']),
    ).toBe(true);
    // E sem o divisor "Detalhe · micro": a tabela já tem cabeçalho próprio, e
    // um separador a devolveria à leitura de "seção nova".
    expect(screen.queryByTestId('divisor-detalhe-micro')).not.toBeInTheDocument();

    await user.click(cta);
    expect(screen.queryByTestId('bloco-tabela-alunos')).not.toBeInTheDocument();
  });

  it('mostra o contexto do recorte junto do filtro', () => {
    render(<VisaoGeralRoute />);
    expect(screen.getByTestId('barra-filtros')).toContainElement(screen.getByTestId('filtro-semestre'));
    expect(screen.getByTestId('contexto-recorte')).toHaveTextContent('6º ano (11º e 12º em evidência)');
    expect(screen.getByTestId('contexto-recorte')).toHaveTextContent('2026.1');
  });

  /**
   * O `Glossario` existia completo e testado, mas NENHUMA tela o montava: os
   * únicos importadores eram arquivos de teste. Era código inalcançável em
   * produção — a gestora não tinha caminho nenhum para "o que é proficiente?".
   */
  it('a barra de filtros traz o gatilho do glossário, ao lado do filtro de semestre', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<VisaoGeralRoute />);

    const gatilho = screen.getByRole('button', { name: 'Entenda as métricas' });
    expect(screen.getByTestId('barra-filtros')).toContainElement(gatilho);

    await user.click(gatilho);
    expect(screen.getByRole('dialog')).toHaveTextContent('Percentual de acerto');
  });

  /**
   * Exportar o documento da Visão Geral (11/09): o botão vive no cabeçalho da
   * tela e é gated pelo `podeExportar` que vem do SERVIDOR — ausente, nunca
   * desabilitado, quando o papel não pode exportar.
   */
  it('o cabeçalho traz o botão de exportar PDF quando o papel pode exportar', () => {
    render(<VisaoGeralRoute />);
    const botao = screen.getByTestId('visao-geral-exportar');
    expect(botao).toHaveTextContent('Exportar PDF');
    expect(screen.getByTestId('barra-filtros')).toContainElement(botao);
  });

  it('sem permissão de exportar, o botão simplesmente não existe', () => {
    vi.mocked(useGestorContexto).mockReturnValue({
      data: {
        iesAtual: { id: 'ies-1', nome: 'IES Teste' },
        iesDisponiveis: [{ id: 'ies-1', nome: 'IES Teste' }],
        podeExportar: false,
        podeVerNominal: true,
      },
      isLoading: false,
      isError: false,
      refetch: () => {},
    } as unknown as ReturnType<typeof useGestorContexto>);

    render(<VisaoGeralRoute />);
    expect(screen.queryByTestId('visao-geral-exportar')).toBeNull();
  });



  it('o overline "Panorama da instituição" nomeia o bloco dos 4 indicadores', () => {
    render(<VisaoGeralRoute />);
    const overline = screen.getByTestId('overline-panorama');
    expect(overline).toHaveTextContent('Panorama da instituição');
    expect(
      overline.compareDocumentPosition(screen.getByTestId('kpis-visao-geral')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  /**
   * A nota da régua nasceu (item B5) como texto solto ao lado do overline,
   * como a referência desenha. Virou tooltip: era uma frase técnica de uma
   * linha inteira, lida uma vez na vida, ocupando altura em toda visita.
   * Continua ao lado do rótulo que explica — só que atrás de um "i", e em
   * linguagem de gestor.
   */
  it('a ajuda da régua fica no "i" ao lado do overline "Panorama da instituição"', () => {
    render(<VisaoGeralRoute />);
    const overline = screen.getByTestId('overline-panorama');
    const gatilho = screen.getByRole('button', { name: 'Como ler a régua dos indicadores' });

    expect(overline.parentElement).toContainElement(gatilho);
  });

  /**
   * O texto continua no DOM (`sr-only`), não só no hover: leitor de tela não
   * passa o mouse, e a explicação é o que sustenta a leitura dos 4 cartões.
   */
  it('a explicação da régua está disponível sem hover, em linguagem de gestor', () => {
    render(<VisaoGeralRoute />);
    const nota = screen.getByTestId('nota-regua-panorama');

    expect(nota.className).toMatch(/\bsr-only\b/);
    expect(nota).toHaveTextContent('o primeiro simulado do período, o anterior e o mais recente');
    expect(nota).toHaveTextContent('Com um único simulado realizado não há o que comparar');
  });

  /**
   * Os insights autogerados por template SQL saíram (10/08): o rodapé da tela
   * é a leitura estratégica, agora no escopo INSTITUCIONAL — a mesma
   * superfície do Detalhamento, mas respondendo à pergunta desta página em vez
   * de a um recorte de simulados.
   */
  it('fecha a tela com a leitura estratégica institucional, não com os insights de template', () => {
    render(<VisaoGeralRoute />);
    expect(screen.getByTestId('bloco-leitura-estrategica')).toBeInTheDocument();
    expect(screen.queryByTestId('bloco-insights')).not.toBeInTheDocument();
    expect(screen.queryByText(/Clínica Médica está em nível crítico/)).not.toBeInTheDocument();
  });


  it('não existe nenhuma coluna nem rótulo "Nota TRI" na tela (caso crítico nº2)', () => {
    render(<VisaoGeralRoute />);
    expect(screen.queryByText(/Nota TRI/i)).not.toBeInTheDocument();
  });

  /**
   * Task 4, Step 2 — `useProvaOficial` alimenta um bloco PRÓPRIO, acima do
   * Panorama, sem tocar em nenhum dos 4 KPIs (que continuam vindo só de
   * `useVisaoGeral`/`visaoGeralFake`, nunca da prova oficial — spec D5: a
   * prova é excluída de `get_gestor_visao_geral`).
   */
  it('com uma prova oficial no recorte, mostra o bloco dedicado sem alterar os KPIs contratados', () => {
    mockUseProvaOficial.mockReturnValue({
      data: {
        provas: [
          {
            simuladoId: 'sim-enamed-1',
            nome: 'ENAMED 2026',
            data: '2026-11-08T00:00:00.000Z',
            participantes: 124,
            comTri: 124,
            conceito: 4,
            proficientesPct: 72,
            mediaAcertos: 66.9,
            totalQuestoes: 100,
            amostraPequena: false,
            numeracaoCaderno2: {},
          },
        ],
        idsProvasOficiais: ['sim-enamed-1'],
      },
      meta: metaFake,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useProvaOficial>);

    render(<VisaoGeralRoute />);

    expect(screen.getByText(/ENAMED 2026/)).toBeInTheDocument();
    // Contrato KPI inalterado versus o caso sem prova: o mesmo "realizados"
    // de `visaoGeralFake` (3) continua saindo dos 4 indicadores.
    expect(screen.getByTestId('kpis-visao-geral')).toHaveTextContent('3');
  });

  /**
   * Fix round 1 (achado de revisão de código, Task 4): antes desta correção
   * o bloco da prova oficial só tratava o caminho feliz
   * (`provaOficial.data?.provas.map(...)`) — um erro da RPC
   * `get_gestor_prova_oficial` ficava indistinguível de "nenhuma prova
   * oficial liberada neste recorte", ao contrário dos outros blocos da tela
   * (Panorama/Gráfico), que passam pelo mesmo tratamento de
   * estado/erro/retry de `BlocoGestor`.
   */
  it('erro em useProvaOficial mostra o estado de erro do bloco, com retry que chama refetch', async () => {
    const user = userEvent.setup();
    const refetchProvaOficial = vi.fn();
    mockUseProvaOficial.mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: false,
      isError: true,
      refetch: refetchProvaOficial,
    } as unknown as ReturnType<typeof useProvaOficial>);

    render(<VisaoGeralRoute />);

    // O resto da tela segue de pé — mesmo contrato dos outros blocos.
    expect(screen.getByTestId('kpis-visao-geral')).toBeInTheDocument();
    expect(screen.queryByTestId('bloco-prova-oficial')).not.toBeInTheDocument();

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('Algo deu errado');
    const botaoRetry = within(alerta).getByRole('button', { name: 'Tentar novamente' });

    await user.click(botaoRetry);
    expect(refetchProvaOficial).toHaveBeenCalledTimes(1);
  });

  /**
   * Invariante 8 do handoff: a Visão Geral fala com a GESTORA. A copy do CTA
   * para o micro é fechada — "Ver visão detalhada", nunca "drill-down" — e a
   * tela não empresta linguagem de aluno nem vira checklist de pendências.
   * Nada disso tinha teste: o invariante já estava violado na copy (a string
   * não existia em `src/`) e nenhuma suíte acusava.
   */
  it('o CTA para o micro usa a copy canônica "Ver visão detalhada"', () => {
    render(<VisaoGeralRoute />);

    // `button`, não `link`: o CTA ABRE a tabela de alunos, que só monta sob
    // demanda — um `<a href="#…">` apontaria para um alvo inexistente. O
    // `aria-controls` mantém a relação com o bloco que ele revela.
    const cta = screen.getByRole('button', { name: /Ver visão detalhada/ });
    expect(screen.getByTestId('bloco-visao-alunos')).toContainElement(cta);
    expect(cta).toHaveAttribute('aria-controls', 'alunos-detalhe');
    expect(screen.getByTestId('gestor-visao-geral').textContent).not.toMatch(/drill.?down/i);
  });

  it('não usa linguagem de aluno nem checklist de pendências em nenhum ponto da tela', () => {
    render(<VisaoGeralRoute />);
    const texto = screen.getByTestId('gestor-visao-geral').textContent ?? '';

    for (const proibido of [/\bestude\b/i, /\brevise\b/i, /\bpratique\b/i, /seu ponto fraco/i]) {
      expect(
        texto,
        `a Visão Geral fala com a gestora, não com o aluno — encontrado ${proibido}`,
      ).not.toMatch(proibido);
    }
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('área, especialidade e tema usam % de acerto e nunca proficiência (caso crítico nº14)', () => {
    render(<VisaoGeralRoute />);
    const diagnostico = screen.getByTestId('bloco-diagnostico');
    expect(diagnostico).toHaveTextContent('percentual de acerto');
    expect(diagnostico.textContent).not.toMatch(/profici/i);

    const grafico = screen.getByTestId('grafico-protagonista');
    expect(grafico).toHaveTextContent('Evolução institucional');
  });

  it('erro em um bloco não deixa a tela em branco: KPIs seguem, só a tabela mostra erro', async () => {
    mockUseAlunos.mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useAlunos>);
    const user = userEvent.setup();
    render(<VisaoGeralRoute />);

    // A tabela agora é sob demanda — para provar que o erro DELA não derruba a
    // tela, é preciso pedir a tabela primeiro.
    await user.click(screen.getByTestId('link-visao-detalhada'));

    expect(screen.getByTestId('kpis-visao-geral')).toBeInTheDocument();
    expect(screen.getByTestId('grafico-protagonista')).toBeInTheDocument();
    expect(screen.getByTestId('bloco-tabela-alunos')).toHaveTextContent('Não foi possível carregar a lista de alunos');
  });

  it('loading da query da tela mostra skeletons com altura reservada, sem sumir com a barra de filtros', () => {
    mockUseVisaoGeral.mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useVisaoGeral>);
    vi.useFakeTimers();
    render(<VisaoGeralRoute />);

    // A barra de filtros é moldura estática — nunca espera a regra dos 400ms.
    expect(screen.getByTestId('barra-filtros')).toBeInTheDocument();

    /* `KpiCard` só materializa o skeleton composto (spec §5, item 1) depois
       que `useDelayedLoading` vence os 400ms (spec de motion §7) — ver
       `KpiCard.test.tsx`. */
    act(() => {
      vi.advanceTimersByTime(401);
    });
    expect(screen.getAllByTestId('kpi-skeleton')).toHaveLength(4);
    expect(screen.getByTestId('bloco-grafico-loading')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('faixa de recorte parcial não aparece mesmo com meta.partial true', () => {
    mockUseVisaoGeral.mockReturnValue({
      data: visaoGeralFake,
      meta: { ...metaFake, partial: true },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useVisaoGeral>);

    render(<VisaoGeralRoute />);
    expect(screen.queryByTestId('faixa-parcial')).not.toBeInTheDocument();
  });

  it('abrir o drawer de temas pela cascata não desmonta o resto da tela e repassa a grande área do nó pai', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    // Nível 1 (node=null): grande área "Clínica Médica" (id === nome, como a
    // RPC real devolve). Nível 2 (node='Clínica Médica'): a especialidade
    // "Cardiologia" que o clique tem que abrir no drawer.
    vi.mocked(useDiagnostico).mockImplementation(((_filtros: unknown, node: string | null) =>
      ({
        data:
          node === null
            ? [
                {
                  id: 'Clínica Médica',
                  nome: 'Clínica Médica',
                  nivel: 'grande_area',
                  acertoPct: 27,
                  desempenho: 'critico',
                  amostra: 118,
                  lowSample: false,
                  temFilhos: true,
                },
              ]
            : [
                {
                  id: 'esp-cardio',
                  nome: 'Cardiologia',
                  nivel: 'especialidade',
                  acertoPct: 24,
                  desempenho: 'critico',
                  amostra: 90,
                  lowSample: false,
                  temFilhos: true,
                },
              ],
        meta: metaFake,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      })) as unknown as typeof useDiagnostico);

    render(<VisaoGeralRoute />);
    await user.click(screen.getByRole('button', { name: 'Abrir cascata de desempenho crítico' }));
    await user.click(screen.getByRole('button', { name: /Clínica Médica/ }));
    await user.click(screen.getByRole('button', { name: /Cardiologia/ }));

    expect(screen.getByRole('dialog')).toHaveAccessibleName(/Temas de Cardiologia/i);
    expect(screen.getByTestId('kpis-visao-geral')).toBeInTheDocument();

    // PROVA da correção: a grande área que chega à RPC de temas é a do nó
    // pai que originou o clique ('Clínica Médica'), nunca o placeholder ''
    // (que faria a lista de temas vir sempre vazia, mesmo com dado real).
    expect(useDiagnosticoTemas).toHaveBeenCalledWith(expect.anything(), 'esp-cardio', 'Clínica Médica');
  });

  it('clicar em "Exportar recorte" no DrawerTemas gera um arquivo CSV de verdade e confirma (achados 1 e 3 · auditoria 09/08 B4)', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    vi.mocked(useDiagnostico).mockImplementation(((_filtros: unknown, node: string | null) =>
      ({
        data:
          node === null
            ? [
                {
                  id: 'Clínica Médica',
                  nome: 'Clínica Médica',
                  nivel: 'grande_area',
                  acertoPct: 27,
                  desempenho: 'critico',
                  amostra: 118,
                  lowSample: false,
                  temFilhos: true,
                },
              ]
            : [
                {
                  id: 'esp-cardio',
                  nome: 'Cardiologia',
                  nivel: 'especialidade',
                  acertoPct: 24,
                  desempenho: 'critico',
                  amostra: 90,
                  lowSample: false,
                  temFilhos: true,
                },
              ],
        meta: metaFake,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      })) as unknown as typeof useDiagnostico);

    render(<VisaoGeralRoute />);
    await user.click(screen.getByRole('button', { name: 'Abrir cascata de desempenho crítico' }));
    await user.click(screen.getByRole('button', { name: /Clínica Médica/ }));
    await user.click(screen.getByRole('button', { name: /Cardiologia/ }));

    // Antes este clique era um no-op (`() => undefined`) e depois um toast de
    // "ainda não disponível". Agora tem de produzir DUAS provas: o download do
    // arquivo (espionado em `URL.createObjectURL`) e a confirmação na tela.
    const criarUrl = vi.fn(() => 'blob:csv');
    const revogarUrl = vi.fn();
    const urlOriginal = { criar: URL.createObjectURL, revogar: URL.revokeObjectURL };
    URL.createObjectURL = criarUrl as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = revogarUrl as unknown as typeof URL.revokeObjectURL;

    try {
      await user.click(screen.getByRole('button', { name: 'Exportar recorte' }));
    } finally {
      URL.createObjectURL = urlOriginal.criar;
      URL.revokeObjectURL = urlOriginal.revogar;
    }

    expect(criarUrl).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining('CSV') }),
    );
  });


  it('sem ?ies na URL e com o contexto do gestor ainda carregando, mostra loading — nunca afirma "sem dados" antes de perguntar (achados 2 e 4)', () => {
    mockUseFiltrosGestor.mockReturnValue(filtrosFake({ iesId: null }));
    vi.mocked(useGestorContexto).mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGestorContexto>);
    // Com `iesId` nulo a query da tela nasce DESABILITADA: no React Query v5
    // `isLoading` só é `true` com um fetch em andamento — uma query
    // `enabled:false` fica em 'pending'/'idle' e `isLoading` NUNCA vira
    // `true` por conta própria. É exatamente o que a rota real observaria.
    mockUseVisaoGeral.mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useVisaoGeral>);

    vi.useFakeTimers();
    render(<VisaoGeralRoute />);

    expect(screen.getByTestId('barra-filtros')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(401);
    });
    expect(screen.getAllByTestId('kpi-skeleton')).toHaveLength(4);
    expect(screen.getByTestId('bloco-grafico-loading')).toBeInTheDocument();
    expect(screen.queryByText('Sem simulados realizados neste recorte.')).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('erro ao carregar o contexto do gestor aparece como erro na tela, nunca como "sem dados" — o retry refaz o contexto (achados 2 e 4)', async () => {
    const refetchContexto = vi.fn();
    const user = userEvent.setup();
    mockUseFiltrosGestor.mockReturnValue(filtrosFake({ iesId: null }));
    vi.mocked(useGestorContexto).mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: false,
      isError: true,
      refetch: refetchContexto,
    } as unknown as ReturnType<typeof useGestorContexto>);
    mockUseVisaoGeral.mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useVisaoGeral>);

    render(<VisaoGeralRoute />);

    expect(screen.queryByText('Sem simulados realizados neste recorte.')).not.toBeInTheDocument();
    const botoesRetry = screen.getAllByRole('button', { name: 'Tentar novamente' });
    expect(botoesRetry.length).toBeGreaterThan(0);

    await user.click(botoesRetry[0]);
    expect(refetchContexto).toHaveBeenCalledTimes(1);
  });

  it('com ?ies já presente na URL, uma falha do contexto do gestor NÃO derruba uma tela com dado bom — a query já dispara pelo valor da URL (ressalva do achado 4)', () => {
    mockUseFiltrosGestor.mockReturnValue(filtrosFake({ iesId: 'ies-1' }));
    vi.mocked(useGestorContexto).mockReturnValue({
      data: undefined,
      meta: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGestorContexto>);
    // `iesId` já vem da URL: a query da tela nasce habilitada e roda seu
    // próprio ciclo, independente do contexto (que aqui está em erro).
    mockUseVisaoGeral.mockReturnValue({
      data: visaoGeralFake,
      meta: metaFake,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useVisaoGeral>);

    render(<VisaoGeralRoute />);

    expect(screen.getByTestId('kpis-visao-geral')).toBeInTheDocument();
    expect(screen.getByTestId('grafico-protagonista')).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar este indicador.')).not.toBeInTheDocument();
    expect(screen.queryByText('Sem simulados realizados neste recorte.')).not.toBeInTheDocument();
  });

  /**
   * Cenário 1 da revisão de 05/08: `useVisaoGeral` serve `placeholderData` na
   * troca de IES/semestre, então `data`/`meta` são do recorte ANTERIOR com
   * `isLoading: false`. Sem consumir `isPlaceholderData`, `estado` caía em 'ok'
   * e a tela afirmava números velhos sob um seletor já trocado — e o
   * `ContextoDoRecorte` emparelhava o semestre NOVO (URL) com o período VELHO
   * (meta), a afirmação mais errada da tela.
   */
  describe('troca de recorte com dado do recorte anterior na tela (cenário 1)', () => {
    const emTransicao = (over: Record<string, unknown> = {}) =>
      mockUseVisaoGeral.mockReturnValue({
        data: visaoGeralFake,
        meta: metaFake,
        isLoading: false,
        isError: false,
        isPlaceholderData: true,
        isFetching: true,
        refetch: vi.fn(),
        ...over,
      } as unknown as ReturnType<typeof useVisaoGeral>);

    it('anuncia a transição nos dois canais: aria-busy na região e faixa role="status"', () => {
      emTransicao();
      mockUseFiltrosGestor.mockReturnValue(filtrosFake({ semestre: '11' }));
      render(<VisaoGeralRoute />);

      expect(screen.getByTestId('gestor-visao-geral')).toHaveAttribute('aria-busy', 'true');
      const faixa = screen.getByTestId('faixa-transicao-recorte');
      expect(faixa).toHaveAttribute('role', 'status');
      expect(faixa).toHaveTextContent(/ainda são do recorte anterior/i);
    });

    it('o dado anterior continua visível — o remédio é anunciar, não piscar a tela para vazio', () => {
      emTransicao();
      render(<VisaoGeralRoute />);

      expect(screen.getByTestId('kpis-visao-geral')).toBeInTheDocument();
      expect(screen.getByTestId('grafico-protagonista')).toBeInTheDocument();
      expect(screen.queryByTestId('bloco-grafico-loading')).not.toBeInTheDocument();
      expect(screen.queryByText('Sem simulados realizados neste recorte.')).not.toBeInTheDocument();
    });

    it('o ContextoDoRecorte não encosta o semestre NOVO no período do recorte anterior', () => {
      emTransicao();
      mockUseFiltrosGestor.mockReturnValue(filtrosFake({ semestre: '11' }));
      render(<VisaoGeralRoute />);

      const contexto = screen.getByTestId('contexto-recorte');
      // O rótulo do recorte novo aparece...
      expect(contexto).toHaveTextContent('11º semestre');
      // ...mas o período do recorte VELHO (metaFake) não é afirmado ao lado dele.
      expect(contexto).not.toHaveTextContent(metaFake.periodo);
      expect(screen.getByTestId('contexto-recorte-atualizando')).toBeInTheDocument();
      // E não há rastreabilidade prometendo procedência de um número que ainda não veio.
      expect(contexto.querySelector('[data-testid="rastreabilidade-texto"]')).toBeNull();
    });

    it('fora da transição, período e rastreabilidade voltam ao contexto do recorte', () => {
      render(<VisaoGeralRoute />);

      const contexto = screen.getByTestId('contexto-recorte');
      expect(contexto).toHaveTextContent(metaFake.periodo);
      expect(contexto.querySelector('[data-testid="rastreabilidade-texto"]')).not.toBeNull();
      expect(screen.getByTestId('gestor-visao-geral')).toHaveAttribute('aria-busy', 'false');
      expect(screen.queryByTestId('faixa-transicao-recorte')).not.toBeInTheDocument();
    });
  });
});

describe('BlocoGestor', () => {
  it('contém o erro de render de um filho sem derrubar o resto da página, com o MESMO contrato de fallback de BlocoErrorBoundary (role=alert)', () => {
    // Regressão do achado 1 (revisão 03/08): o fallback de erro de RENDER no
    // ramo `ok` era um `<p>` estático sem `role`, sem retry e sem `onError` —
    // um contrato estritamente pior que `BlocoErrorBoundary` (Fase 2) para o
    // MESMO tipo de falha. Este teste afirma o contrato bom (`getByRole('alert')`),
    // como `primitivas.test.tsx` já faz para `BlocoErrorBoundary`.
    const Bomba = () => {
      throw new Error('quebrou');
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(
      <>
        <BlocoGestor estado="ok" bloco="teste">
          <Bomba />
        </BlocoGestor>
        <p>vizinho intacto</p>
      </>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('vizinho intacto')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('"Tentar novamente" do fallback de erro de render remonta o bloco', () => {
    // Mesmo contrato de retry que `primitivas.test.tsx` prova para
    // `BlocoErrorBoundary` — aqui a falha é transitória e uma flag externa
    // simula a causa sendo resolvida entre o erro e o retry.
    let deveQuebrar = true;
    const Instavel = () => {
      if (deveQuebrar) throw new Error('quebrou');
      return <div>bloco ok</div>;
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(
      <BlocoGestor estado="ok" bloco="teste">
        <Instavel />
      </BlocoGestor>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    deveQuebrar = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(screen.getByText('bloco ok')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    spy.mockRestore();
  });
});

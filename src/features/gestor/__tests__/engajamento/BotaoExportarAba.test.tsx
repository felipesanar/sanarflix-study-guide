import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-router-dom', async () => await vi.importActual('react-router-dom'));

const mockVisao = vi.fn();
const mockQuestoes = vi.fn();
const mockConteudos = vi.fn();
const mockBase = vi.fn();
vi.mock('@/features/gestor/api/engajamento', () => ({
  useEngajamentoVisaoGeral: (...a: unknown[]) => mockVisao(...a),
  useEngajamentoQuestoes: (...a: unknown[]) => mockQuestoes(...a),
  useEngajamentoConteudos: (...a: unknown[]) => mockConteudos(...a),
  buscarBaseAtiva: (...a: unknown[]) => mockBase(...a),
}));

const mockContexto = vi.fn();
vi.mock('@/features/gestor/api/queries', () => ({ useGestorContexto: () => mockContexto() }));

const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mockToast }) }));

const mockBaixar = vi.fn();
vi.mock('@/features/gestor/lib/exportarCsv', async () => ({
  ...(await vi.importActual<typeof import('@/features/gestor/lib/exportarCsv')>('@/features/gestor/lib/exportarCsv')),
  baixarCsvSecoes: (...a: unknown[]) => mockBaixar(...a),
}));

const mockPdf = vi.fn();
vi.mock('@/features/gestor/lib/exportarEngajamentoPdf', () => ({
  baixarPdfEngajamento: (...a: unknown[]) => mockPdf(...a),
}));

import { BotaoExportarAba } from '@/features/gestor/components/engajamento/BotaoExportarAba';
import type { FiltrosEngajamento } from '@/features/gestor/hooks/useFiltrosEngajamento';
import type { BaseAtivaEngajamento } from '@/features/gestor/api/types-engajamento';
import { conteudosParacatu } from '../fixtures/engajamento/conteudos';
import { questoesParacatu } from '../fixtures/engajamento/questoes';
import { resultadoGestor, visaoGeralComAluno, visaoGeralParacatu } from '../fixtures/engajamento/visaoGeral';

/**
 * Botão "Exportar" do cabeçalho nas 3 abas (spec §10.7, P16): relatório em Excel/PDF, escolha entre a base do período
 * e a base atual, e a lista nominal de alunos da base (só com `podeExportar`).
 */

const filtros = (extra: Partial<FiltrosEngajamento> = {}): FiltrosEngajamento => ({
  iesId: 'ies-1',
  periodo: '6m',
  de: null,
  ate: null,
  inicio: '2026-05-01',
  fim: '2026-10-22',
  semestre: null,
  alunoId: null,
  tipo: 'todos',
  setPeriodo: vi.fn(),
  setSemestre: vi.fn(),
  setAluno: vi.fn(),
  setTipo: vi.fn(),
  limparFiltroPagina: vi.fn(),
  ...extra,
});

/** Período até 31/10 com hoje em 14/12: a base era 102 e hoje é 90 (o caso da FAI). */
const FILTROS_PASSADO = () => filtros({ inicio: '2026-10-01', fim: '2026-10-31' });
const visaoNoPassado = () => {
  const d = visaoGeralParacatu();
  d.periodo = { ...d.periodo, inicio: '2026-10-01', fim: '2026-10-31', hoje: '2026-12-14', dataBase: '2026-10-31' };
  d.kpis = { ...d.kpis, baseAtiva: 90, baseAtivaFim: 102 };
  return d;
};

const LISTA: BaseAtivaEngajamento = {
  dataBase: '2026-10-31',
  total: 2,
  alunos: [
    { nome: 'Ana Clara Ribeiro', email: 'ana@fai.com.br', semestre: 12, perfil: 'Aluno', situacao: 'Inativo' },
    { nome: 'Bruno Alves', email: 'bruno@fai.com.br', semestre: 12, perfil: 'Aluno', situacao: 'Ativo' },
  ],
};

const montar = (url: string, props: Partial<React.ComponentProps<typeof BotaoExportarAba>> = {}) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <BotaoExportarAba filtros={props.filtros ?? filtros()} iesNome="PARACATU" {...props} />
    </MemoryRouter>,
  );

const gatilho = () => screen.getByRole('button', { name: 'Exportar' });
const abrir = async () => {
  const user = userEvent.setup();
  await user.click(gatilho());
  return user;
};
const item = (nome: string | RegExp) => screen.getByRole('menuitem', { name: nome });
const linhasIndicadores = (secoes: Array<{ linhas: unknown[] }>) =>
  (secoes[0].linhas as Array<Record<string, string | number | null>>).map((l) => `${l.Indicador};${l.Valor}`);

describe('BotaoExportarAba', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVisao.mockReturnValue(resultadoGestor(visaoGeralParacatu()));
    mockQuestoes.mockReturnValue(resultadoGestor(questoesParacatu()));
    mockConteudos.mockReturnValue(resultadoGestor(conteudosParacatu()));
    mockContexto.mockReturnValue({ data: { podeExportar: false } });
    mockBase.mockResolvedValue(LISTA);
  });

  describe('relatório da aba (Excel e PDF)', () => {
    it('Visão geral: baixa as 7 seções com o nome gestor-engajamento-visao-geral-paracatu-…', async () => {
      montar('/gestor/engajamento?ies=ies-1');
      await abrir();
      await userEvent.click(item('Excel'));
      expect(mockBaixar).toHaveBeenCalledTimes(1);
      const [nome, secoes] = mockBaixar.mock.calls[0];
      expect(nome).toMatch(/^gestor-engajamento-visao-geral-paracatu-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(secoes).toHaveLength(7);
      expect(mockQuestoes).not.toHaveBeenCalled();
      expect(mockConteudos).not.toHaveBeenCalled();
    });

    it('PDF: gera o PDF com as mesmas seções e o nome .pdf', async () => {
      montar('/gestor/engajamento?ies=ies-1');
      await abrir();
      await userEvent.click(item('PDF'));
      expect(mockBaixar).not.toHaveBeenCalled();
      expect(mockPdf).toHaveBeenCalledTimes(1);
      const [nome, secoes, ctx] = mockPdf.mock.calls[0];
      expect(nome).toMatch(/^gestor-engajamento-visao-geral-paracatu-\d{4}-\d{2}-\d{2}\.pdf$/);
      expect(secoes).toHaveLength(7);
      expect(ctx).toEqual({ aba: 'visao-geral', iesNome: 'PARACATU' });
    });

    it('Questões: só consulta a aba de Questões e baixa as 4 seções', async () => {
      montar('/gestor/engajamento/questoes?ies=ies-1');
      await abrir();
      await userEvent.click(item('Excel'));
      const [nome, secoes] = mockBaixar.mock.calls[0];
      expect(nome).toMatch(/^gestor-engajamento-questoes-paracatu-/);
      expect(secoes).toHaveLength(4);
      expect(mockVisao).not.toHaveBeenCalled();
      expect(mockConteudos).not.toHaveBeenCalled();
    });

    it('Conteúdos: baixa as 4 seções, com o tipo do filtro no recorte', async () => {
      montar('/gestor/engajamento/conteudos?ies=ies-1', { filtros: filtros({ tipo: 'video' }) });
      await abrir();
      await userEvent.click(item('Excel'));
      const [nome, secoes] = mockBaixar.mock.calls[0];
      expect(nome).toMatch(/^gestor-engajamento-conteudos-paracatu-/);
      expect(secoes[0].titulo).toContain('Tipo: Vídeo');
    });

    it('o aluno filtrado entra na linha do recorte da Visão geral', async () => {
      montar('/gestor/engajamento?ies=ies-1', { alunoNome: 'Ana Clara Ribeiro' });
      await abrir();
      await userEvent.click(item('Excel'));
      expect(mockBaixar.mock.calls[0][1][0].titulo).toContain('Aluno: Ana Clara Ribeiro');
    });

    it('o semestre filtrado entra no recorte', async () => {
      montar('/gestor/engajamento/questoes?ies=ies-1', { filtros: filtros({ semestre: 8 }) });
      await abrir();
      await userEvent.click(item('Excel'));
      expect(mockBaixar.mock.calls[0][1][0].titulo).toContain('Semestre: 8º');
    });

    it('sem dado ainda da aba e sem permissão de lista, o botão fica desabilitado', () => {
      mockQuestoes.mockReturnValue(resultadoGestor(undefined));
      montar('/gestor/engajamento/questoes?ies=ies-1');
      expect(gatilho()).toBeDisabled();
    });

    it('sem o nome da IES (visão geral ainda não carregou), desabilitado', () => {
      mockContexto.mockReturnValue({ data: { podeExportar: true } });
      montar('/gestor/engajamento?ies=ies-1', { iesNome: undefined });
      expect(gatilho()).toBeDisabled();
    });

    it('o relatório agregado não depende de podeExportar: sem a permissão, o botão e o Excel funcionam', async () => {
      mockContexto.mockReturnValue({ data: { podeExportar: false } });
      montar('/gestor/engajamento?ies=ies-1');
      expect(gatilho()).toBeEnabled();
      await abrir();
      expect(item('Excel')).not.toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('escolha da base (do período ou atual)', () => {
    it('período terminando hoje: não há o que escolher, o menu não mostra "Base de alunos"', async () => {
      mockContexto.mockReturnValue({ data: { podeExportar: true } });
      montar('/gestor/engajamento?ies=ies-1'); // fim 22/10 === hoje 22/10
      await abrir();
      expect(screen.queryByText('Base de alunos')).toBeNull();
      expect(screen.queryByRole('menuitemradio')).toBeNull();
    });

    it('período no passado: as duas bases aparecem com as datas, e "do período" já vem marcada', async () => {
      mockVisao.mockReturnValue(resultadoGestor(visaoNoPassado()));
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      await abrir();
      expect(screen.getByText('Base de alunos')).toBeInTheDocument();
      const doPeriodo = screen.getByRole('menuitemradio', { name: 'Do período, em 31/10/2026' });
      const atual = screen.getByRole('menuitemradio', { name: 'Atual, em 14/12/2026' });
      expect(doPeriodo).toHaveAttribute('aria-checked', 'true');
      expect(atual).toHaveAttribute('aria-checked', 'false');
    });

    it('relatório com a base do período: "Base ativa em 31/10/2026;102" e, abaixo, a base de hoje', async () => {
      mockVisao.mockReturnValue(resultadoGestor(visaoNoPassado()));
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      await abrir();
      await userEvent.click(item('Excel'));
      expect(linhasIndicadores(mockBaixar.mock.calls[0][1]).slice(0, 2)).toEqual([
        'Base ativa em 31/10/2026;102',
        'Base ativa hoje (base dos demais indicadores);90',
      ]);
    });

    it('trocar para a base atual mantém o menu aberto e o relatório sai só com a base de hoje', async () => {
      mockVisao.mockReturnValue(resultadoGestor(visaoNoPassado()));
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      const user = await abrir();
      await user.click(screen.getByRole('menuitemradio', { name: 'Atual, em 14/12/2026' }));
      // o menu continua aberto depois de escolher a base
      expect(screen.getByRole('menuitemradio', { name: 'Atual, em 14/12/2026' })).toHaveAttribute('aria-checked', 'true');
      await user.click(item('PDF'));
      const [, secoes] = mockPdf.mock.calls[0];
      expect(linhasIndicadores(secoes)[0]).toBe('Base ativa hoje;90');
    });

    it('Questões sem permissão de lista: a base não afeta nada nessa aba, então a escolha não aparece', async () => {
      montar('/gestor/engajamento/questoes?ies=ies-1', { filtros: FILTROS_PASSADO(), hoje: '2026-12-14' });
      await abrir();
      expect(screen.queryByText('Base de alunos')).toBeNull();
    });

    it('Questões com permissão de lista: a escolha aparece, porque a lista depende dela', async () => {
      mockContexto.mockReturnValue({ data: { podeExportar: true } });
      montar('/gestor/engajamento/questoes?ies=ies-1', { filtros: FILTROS_PASSADO(), hoje: '2026-12-14' });
      await abrir();
      expect(screen.getByText('Base de alunos')).toBeInTheDocument();
    });

    it('Visão geral com aluno filtrado e sem permissão de lista: o relatório não traz a base, a escolha não aparece', async () => {
      const d = visaoGeralComAluno();
      d.periodo = { ...d.periodo, fim: '2026-10-31', hoje: '2026-12-14' };
      mockVisao.mockReturnValue(resultadoGestor(d));
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      await abrir();
      expect(screen.queryByText('Base de alunos')).toBeNull();
    });
  });

  describe('lista de alunos da base (nome, e-mail, semestre, perfil e situação)', () => {
    beforeEach(() => {
      mockContexto.mockReturnValue({ data: { podeExportar: true } });
      mockVisao.mockReturnValue(resultadoGestor(visaoNoPassado()));
    });

    it('sem podeExportar, a lista não existe no menu (tem e-mail, é dado pessoal)', async () => {
      mockContexto.mockReturnValue({ data: { podeExportar: false } });
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      await abrir();
      expect(screen.queryByText('Lista de alunos da base')).toBeNull();
      expect(screen.queryByRole('menuitem', { name: /nome, e-mail, semestre, perfil e situação/ })).toBeNull();
    });

    it('com podeExportar e a base do período: busca a lista em 31/10 e baixa o arquivo com as 4 colunas', async () => {
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      await abrir();
      await userEvent.click(item(/nome, e-mail, semestre, perfil e situação/));

      await waitFor(() => expect(mockBaixar).toHaveBeenCalledTimes(1));
      expect(mockBase).toHaveBeenCalledTimes(1);
      expect(mockBase.mock.calls[0][0]).toMatchObject({ iesId: 'ies-1', semestre: null });
      expect(mockBase.mock.calls[0][1]).toBe('2026-10-31');

      const [nome, secoes] = mockBaixar.mock.calls[0];
      expect(nome).toMatch(/^gestor-engajamento-base-ativa-paracatu-em-2026-10-31-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(secoes).toHaveLength(1);
      expect(secoes[0].titulo).toBe('Base ativa em 31/10/2026 · IES: PARACATU · Semestre: Todos · 2 alunos');
      expect(secoes[0].colunas.map((c: { cabecalho: string }) => c.cabecalho)).toEqual([
        'Nome',
        'E-mail',
        'Semestre',
        'Perfil',
        'Situação na plataforma (hoje)',
      ]);
      expect(secoes[0].linhas).toHaveLength(2);
    });

    it('com a base atual escolhida, a lista é de hoje (o "hoje" do servidor)', async () => {
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      const user = await abrir();
      await user.click(screen.getByRole('menuitemradio', { name: 'Atual, em 14/12/2026' }));
      await user.click(item(/nome, e-mail, semestre, perfil e situação/));
      await waitFor(() => expect(mockBase).toHaveBeenCalledTimes(1));
      expect(mockBase.mock.calls[0][1]).toBe('2026-12-14');
    });

    it('o semestre filtrado da tela recorta a lista (vai na consulta e no título)', async () => {
      montar('/gestor/engajamento?ies=ies-1', { filtros: { ...FILTROS_PASSADO(), semestre: 12 } });
      await abrir();
      await userEvent.click(item(/nome, e-mail, semestre, perfil e situação/));
      await waitFor(() => expect(mockBaixar).toHaveBeenCalledTimes(1));
      expect(mockBase.mock.calls[0][0]).toMatchObject({ semestre: 12 });
      expect(mockBaixar.mock.calls[0][1][0].titulo).toContain('Semestre: 12º');
    });

    it('funciona também nas abas Questões e Conteúdos, com o "hoje" que o layout passa', async () => {
      montar('/gestor/engajamento/conteudos?ies=ies-1', { filtros: FILTROS_PASSADO(), hoje: '2026-12-14' });
      const user = await abrir();
      await user.click(screen.getByRole('menuitemradio', { name: 'Atual, em 14/12/2026' }));
      await user.click(item(/nome, e-mail, semestre, perfil e situação/));
      await waitFor(() => expect(mockBase).toHaveBeenCalledTimes(1));
      expect(mockBase.mock.calls[0][1]).toBe('2026-12-14');
      expect(mockVisao).not.toHaveBeenCalled();
    });

    it('a lista independe de o relatório da aba já ter carregado', async () => {
      mockVisao.mockReturnValue(resultadoGestor(undefined));
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO(), hoje: '2026-12-14' });
      expect(gatilho()).toBeEnabled();
      await abrir();
      expect(item('Excel')).toHaveAttribute('aria-disabled', 'true');
      expect(item('PDF')).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(item(/nome, e-mail, semestre, perfil e situação/));
      await waitFor(() => expect(mockBaixar).toHaveBeenCalledTimes(1));
    });

    it('erro na busca: avisa por toast destrutivo e não baixa nada', async () => {
      mockBase.mockRejectedValue(new Error('rpc'));
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      await abrir();
      await userEvent.click(item(/nome, e-mail, semestre, perfil e situação/));
      await waitFor(() => expect(mockToast).toHaveBeenCalledTimes(1));
      expect(mockToast.mock.calls[0][0]).toMatchObject({ variant: 'destructive' });
      expect(mockBaixar).not.toHaveBeenCalled();
    });

    it('depois de um erro dá para tentar de novo (o bloqueio de clique duplo é liberado)', async () => {
      mockBase.mockRejectedValueOnce(new Error('rpc')).mockResolvedValueOnce(LISTA);
      montar('/gestor/engajamento?ies=ies-1', { filtros: FILTROS_PASSADO() });
      const user = await abrir();
      await user.click(item(/nome, e-mail, semestre, perfil e situação/));
      await waitFor(() => expect(mockToast).toHaveBeenCalledTimes(1));
      await user.click(gatilho());
      await user.click(item(/nome, e-mail, semestre, perfil e situação/));
      await waitFor(() => expect(mockBaixar).toHaveBeenCalledTimes(1));
      expect(mockBase).toHaveBeenCalledTimes(2);
    });
  });
});

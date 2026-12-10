import { ESTILO_GATILHO_FILTRO } from '@/features/gestor/components/SelectFiltroGestor';
import * as React from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '@/features/gestor/components/Icon';
import { useEngajamentoConteudos, useEngajamentoQuestoes, useEngajamentoVisaoGeral } from '@/features/gestor/api/engajamento';
import type { FiltrosEngajamento } from '@/features/gestor/hooks/useFiltrosEngajamento';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { baixarPdfEngajamento } from '@/features/gestor/lib/exportarEngajamentoPdf';
import { baixarCsvSecoes, type SecaoCsv } from '@/features/gestor/lib/exportarCsv';
import {
  nomeArquivoExportacao,
  secoesConteudos,
  secoesQuestoes,
  secoesVisaoGeral,
  type AbaExportavel,
  type RecorteExportacao,
} from '@/features/gestor/lib/exportarEngajamento';

/**
 * Botão "Exportar" do cabeçalho (spec §12.1, D11/P16): CSV com os números
 * agregados da aba atual, sem dado pessoal e portanto sem depender de
 * `podeExportar`. Sem `onExportar` fica desabilitado (dados da aba ainda não chegaram).
 */
export type FormatoExportacao = 'excel' | 'pdf';

export function BotaoExportar({ onExportar }: { onExportar?: (formato: FormatoExportacao) => void }) {
  const gatilho = (
    <button
      type="button"
      disabled={!onExportar}
      className="inline-flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-60"
      style={{ ...ESTILO_GATILHO_FILTRO, fontWeight: 600 }}
    >
      <Icon name="download" size={15} />
      Exportar
    </button>
  );
  if (!onExportar) return gatilho;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{gatilho}</DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onExportar('excel')}>Excel</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onExportar('pdf')}>PDF</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface BotaoExportarAbaProps {
  filtros: FiltrosEngajamento;
  /** Nome da IES (vem da visão geral); sem ele o botão fica desabilitado. */
  iesNome?: string;
  /** Nome do aluno filtrado, quando há (só vale na Visão geral). */
  alunoNome?: string | null;
}

const BASE = '/gestor/engajamento';

function abaDe(pathname: string): AbaExportavel {
  const limpo = pathname.replace(/\/+$/, '');
  if (limpo === `${BASE}/questoes`) return 'questoes';
  if (limpo === `${BASE}/conteudos`) return 'conteudos';
  return 'visao-geral';
}

function baixar(aba: AbaExportavel, iesNome: string, secoes: SecaoCsv<unknown>[], formato: FormatoExportacao) {
  if (formato === 'pdf') {
    void baixarPdfEngajamento(nomeArquivoExportacao(aba, iesNome, undefined, 'pdf'), secoes, { aba, iesNome });
    return;
  }
  baixarCsvSecoes(nomeArquivoExportacao(aba, iesNome), secoes);
}

/**
 * Cada aba lê a MESMA consulta que a própria tela usa (mesma chave de cache),
 * então o CSV sai dos números que estão na tela, sem outra ida ao servidor. Um
 * componente por aba porque só a aba atual pode consultar.
 */
function ExportarVisaoGeral({ filtros, iesNome, alunoNome }: BotaoExportarAbaProps) {
  const { data } = useEngajamentoVisaoGeral(filtros);
  const recorte: RecorteExportacao = { inicio: filtros.inicio, fim: filtros.fim, semestre: filtros.semestre, alunoNome };
  return (
    <BotaoExportar
      onExportar={data && iesNome ? (formato) => baixar('visao-geral', iesNome, secoesVisaoGeral(data, recorte), formato) : undefined}
    />
  );
}

function ExportarQuestoes({ filtros, iesNome }: BotaoExportarAbaProps) {
  const { data } = useEngajamentoQuestoes(filtros);
  const recorte: RecorteExportacao = { inicio: filtros.inicio, fim: filtros.fim, semestre: filtros.semestre };
  return <BotaoExportar onExportar={data && iesNome ? (formato) => baixar('questoes', iesNome, secoesQuestoes(data, recorte), formato) : undefined} />;
}

function ExportarConteudos({ filtros, iesNome }: BotaoExportarAbaProps) {
  const { data } = useEngajamentoConteudos(filtros);
  const recorte: RecorteExportacao = { inicio: filtros.inicio, fim: filtros.fim, semestre: filtros.semestre, tipo: filtros.tipo };
  return <BotaoExportar onExportar={data && iesNome ? (formato) => baixar('conteudos', iesNome, secoesConteudos(data, recorte), formato) : undefined} />;
}

export function BotaoExportarAba(props: BotaoExportarAbaProps) {
  const { pathname } = useLocation();
  const aba = abaDe(pathname);
  if (aba === 'questoes') return <ExportarQuestoes {...props} />;
  if (aba === 'conteudos') return <ExportarConteudos {...props} />;
  return <ExportarVisaoGeral {...props} />;
}

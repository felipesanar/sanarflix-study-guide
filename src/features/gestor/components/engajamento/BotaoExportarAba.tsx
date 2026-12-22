import { ESTILO_GATILHO_FILTRO } from '@/features/gestor/components/SelectFiltroGestor';
import * as React from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '@/features/gestor/components/Icon';
import {
  buscarBaseAtiva,
  useEngajamentoConteudos,
  useEngajamentoQuestoes,
  useEngajamentoVisaoGeral,
} from '@/features/gestor/api/engajamento';
import { useGestorContexto } from '@/features/gestor/api/queries';
import type { FiltrosEngajamento } from '@/features/gestor/hooks/useFiltrosEngajamento';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { baixarPdfEngajamento } from '@/features/gestor/lib/exportarEngajamentoPdf';
import { baixarCsvSecoes, type SecaoCsv } from '@/features/gestor/lib/exportarCsv';
import { hojeSaoPaulo } from '@/features/gestor/lib/engajamento';
import { formatData } from '@/features/gestor/lib/formatters';
import {
  nomeArquivoBaseAtiva,
  nomeArquivoExportacao,
  secoesBaseAtiva,
  secoesConteudos,
  secoesQuestoes,
  secoesVisaoGeral,
  type AbaExportavel,
  type BaseExportacao,
  type RecorteExportacao,
} from '@/features/gestor/lib/exportarEngajamento';

/**
 * Botão "Exportar" do cabeçalho (spec §12.1, D11/P16). O menu tem até três partes:
 *
 * - **Base de alunos** (só quando o período termina no passado, e só se houver algo que dependa dela): "Do período"
 *   (a foto do último dia do período, o número do card "Base ativa") ou "Atual" (hoje). Vale para as linhas "Base
 *   ativa" do relatório da Visão geral e para a lista de alunos.
 * - **Relatório da aba** (Excel/PDF): os números agregados, sem dado pessoal e portanto sem depender de
 *   `podeExportar`. Sem `onExportar` fica desabilitado (dados da aba ainda não chegaram).
 * - **Lista de alunos da base** (Excel): nome, e-mail, semestre, perfil e situação na plataforma (hoje) de quem é
 *   contado na base escolhida, para o gestor conferir com a lista dele. Tem dado pessoal: só aparece com `podeExportar`.
 */
export type FormatoExportacao = 'excel' | 'pdf';
export type { BaseExportacao };

export interface BotaoExportarProps {
  /** Relatório da aba. */
  onExportar?: (formato: FormatoExportacao, base: BaseExportacao) => void;
  /** Lista nominal da base; ausente quando o usuário não pode exportar dado pessoal. */
  onExportarLista?: (base: BaseExportacao) => void;
  /** As datas das duas bases (`'AAAA-MM-DD'`): `periodo` é o fim do período filtrado, `atual` é hoje. */
  bases?: { periodo: string; atual: string };
  /** O relatório desta aba traz o número da base (só a Visão geral, e não com aluno filtrado). */
  baseNoRelatorio?: boolean;
}

export function BotaoExportar({ onExportar, onExportarLista, bases, baseNoRelatorio = false }: BotaoExportarProps) {
  const [escolha, setEscolha] = React.useState<BaseExportacao>('periodo');
  const habilitado = onExportar !== undefined || onExportarLista !== undefined;

  const gatilho = (
    <button
      type="button"
      disabled={!habilitado}
      className="inline-flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-60"
      style={{ ...ESTILO_GATILHO_FILTRO, fontWeight: 600 }}
    >
      <Icon name="download" size={15} />
      Exportar
    </button>
  );
  if (!habilitado) return gatilho;

  // Com período terminando hoje as duas bases são a mesma: nada a escolher, vale a atual.
  const basesDiferem = bases !== undefined && bases.periodo < bases.atual;
  const mostrarEscolha = basesDiferem && (baseNoRelatorio || onExportarLista !== undefined);
  const base: BaseExportacao = basesDiferem ? escolha : 'atual';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{gatilho}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[260px]">
        {mostrarEscolha && bases ? (
          <>
            <DropdownMenuLabel>Base de alunos</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={base} onValueChange={(v) => setEscolha(v as BaseExportacao)}>
              {/* preventDefault: escolher a base não fecha o menu, a exportação vem logo em seguida. */}
              <DropdownMenuRadioItem value="periodo" onSelect={(e) => e.preventDefault()}>
                Do período, em {formatData(bases.periodo)}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="atual" onSelect={(e) => e.preventDefault()}>
                Atual, em {formatData(bases.atual)}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        ) : null}

        <DropdownMenuLabel>Relatório da aba</DropdownMenuLabel>
        <DropdownMenuItem disabled={!onExportar} onSelect={() => onExportar?.('excel', base)}>
          Excel
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!onExportar} onSelect={() => onExportar?.('pdf', base)}>
          PDF
        </DropdownMenuItem>

        {onExportarLista ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Lista de alunos da base</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onExportarLista(base)}>Excel (nome, e-mail, semestre, perfil e situação)</DropdownMenuItem>
          </>
        ) : null}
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
  /** "Hoje" segundo o servidor (`periodo.hoje` da visão geral); sem ele vale o de São Paulo no navegador. */
  hoje?: string;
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
 * "Lista de alunos da base" (nome, e-mail, semestre e perfil). Só existe com `podeExportar` (dado pessoal) e com o
 * nome da IES; fora disso devolve `undefined` e o item some do menu. Busca no clique (a lista não está na tela) e
 * ignora um segundo clique enquanto a primeira busca não volta.
 */
function useExportarLista(
  filtros: FiltrosEngajamento,
  iesNome: string | undefined,
  hoje: string,
): ((base: BaseExportacao) => void) | undefined {
  const contexto = useGestorContexto();
  const { toast } = useToast();
  const ocupado = React.useRef(false);
  const podeExportar = contexto.data?.podeExportar === true;

  const exportar = React.useCallback(
    async (base: BaseExportacao) => {
      if (ocupado.current || !iesNome) return;
      ocupado.current = true;
      try {
        const lista = await buscarBaseAtiva(filtros, base === 'atual' ? hoje : filtros.fim);
        baixarCsvSecoes(
          nomeArquivoBaseAtiva(iesNome, lista.dataBase),
          secoesBaseAtiva(lista, { iesNome, semestre: filtros.semestre }),
        );
      } catch {
        toast({ variant: 'destructive', description: 'Não foi possível gerar a lista de alunos agora. Tente novamente.' });
      } finally {
        ocupado.current = false;
      }
    },
    [filtros, iesNome, hoje, toast],
  );

  if (!podeExportar || !iesNome) return undefined;
  return (base) => {
    void exportar(base);
  };
}

/**
 * Cada aba lê a MESMA consulta que a própria tela usa (mesma chave de cache),
 * então o CSV sai dos números que estão na tela, sem outra ida ao servidor. Um
 * componente por aba porque só a aba atual pode consultar.
 */
function ExportarVisaoGeral({ filtros, iesNome, alunoNome, hoje }: BotaoExportarAbaProps) {
  const { data } = useEngajamentoVisaoGeral(filtros);
  const hojeDoServidor = data?.periodo.hoje ?? hoje ?? hojeSaoPaulo();
  const exportarLista = useExportarLista(filtros, iesNome, hojeDoServidor);
  const recorte: RecorteExportacao = { inicio: filtros.inicio, fim: filtros.fim, semestre: filtros.semestre, alunoNome };
  return (
    <BotaoExportar
      onExportar={
        data && iesNome
          ? (formato, base) => baixar('visao-geral', iesNome, secoesVisaoGeral(data, recorte, base), formato)
          : undefined
      }
      onExportarLista={exportarLista}
      bases={{ periodo: filtros.fim, atual: hojeDoServidor }}
      baseNoRelatorio={data?.kpis.baseAtivaFim != null}
    />
  );
}

function ExportarQuestoes({ filtros, iesNome, hoje }: BotaoExportarAbaProps) {
  const { data } = useEngajamentoQuestoes(filtros);
  const hojeRef = hoje ?? hojeSaoPaulo();
  const exportarLista = useExportarLista(filtros, iesNome, hojeRef);
  const recorte: RecorteExportacao = { inicio: filtros.inicio, fim: filtros.fim, semestre: filtros.semestre };
  return (
    <BotaoExportar
      onExportar={data && iesNome ? (formato) => baixar('questoes', iesNome, secoesQuestoes(data, recorte), formato) : undefined}
      onExportarLista={exportarLista}
      bases={{ periodo: filtros.fim, atual: hojeRef }}
    />
  );
}

function ExportarConteudos({ filtros, iesNome, hoje }: BotaoExportarAbaProps) {
  const { data } = useEngajamentoConteudos(filtros);
  const hojeRef = hoje ?? hojeSaoPaulo();
  const exportarLista = useExportarLista(filtros, iesNome, hojeRef);
  const recorte: RecorteExportacao = { inicio: filtros.inicio, fim: filtros.fim, semestre: filtros.semestre, tipo: filtros.tipo };
  return (
    <BotaoExportar
      onExportar={data && iesNome ? (formato) => baixar('conteudos', iesNome, secoesConteudos(data, recorte), formato) : undefined}
      onExportarLista={exportarLista}
      bases={{ periodo: filtros.fim, atual: hojeRef }}
    />
  );
}

export function BotaoExportarAba(props: BotaoExportarAbaProps) {
  const { pathname } = useLocation();
  const aba = abaDe(pathname);
  if (aba === 'questoes') return <ExportarQuestoes {...props} />;
  if (aba === 'conteudos') return <ExportarConteudos {...props} />;
  return <ExportarVisaoGeral {...props} />;
}

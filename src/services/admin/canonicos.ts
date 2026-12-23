/**
 * Simulados canônicos: questões e Angoff cadastrados uma vez, aplicações geradas pelo banco.
 * Toda escrita no canônico passa pelas RPCs `admin_*` (migration 20261222171911), que auditam
 * no mesmo commit.
 */
import { supabase } from '@/integrations/supabase/client';
import type { Database, Json } from '@/integrations/supabase/types';
import { Logger } from '@/utils/logger';
import { logAdminAction } from './logAction';

export type ModoTri = 'angoff' | 'sem_angoff' | 'nenhum';
export type StatusCanonico = 'rascunho' | 'publicado' | 'arquivado';

export interface Canonico {
  id: string;
  codigo: string;
  ano: number;
  nome_interno: string;
  descricao: string | null;
  angoff_questoes: number | null;
  status: StatusCanonico;
  /** Número de questões cadastradas. */
  questoes: number;
}

export type QuestaoCanonica = Database['public']['Tables']['questoes_canonicas']['Row'];

/** Campos que `admin_atualizar_questao_canonica` aceita. */
export type CamposQuestao = Partial<
  Pick<
    QuestaoCanonica,
    | 'enunciado'
    | 'alternativa_a'
    | 'alternativa_b'
    | 'alternativa_c'
    | 'alternativa_d'
    | 'alternativa_e'
    | 'correta'
    | 'comentario'
    | 'imagem'
    | 'imagem_2'
    | 'imagem_comentario'
    | 'grande_area'
    | 'especialidade'
    | 'tema'
    | 'competencia'
  >
>;

export type NovaQuestaoCanonica = Required<Omit<CamposQuestao, 'imagem' | 'imagem_2' | 'imagem_comentario'>> & {
  numero: number;
};

export type AplicacaoCanonico = Database['public']['Functions']['admin_canonico_aplicacoes']['Returns'][number];

export interface ItemMapa {
  numero_aplicacao: number;
  numero_canonico: number;
}

const MENSAGENS: Record<string, string> = {
  canonico_nao_encontrado: 'Simulado canônico não encontrado.',
  canonico_nao_publicado: 'Publique o simulado canônico antes de criar aplicações.',
  questao_canonica_nao_encontrada: 'Questão não encontrada no canônico.',
  pai_sem_canonico: 'O simulado de origem não tem canônico.',
  canonico_diferente_do_pai: 'A repescagem precisa usar o mesmo canônico do simulado de origem.',
};

/** Os erros do banco vêm como `codigo: explicação`; aqui fica só o que o admin entende. */
export function mensagemErroCanonico(erro: unknown): string {
  const bruto = erro instanceof Error ? erro.message : String((erro as { message?: string })?.message ?? erro);
  if (bruto.includes('simulados_canonicos_ano_codigo_key')) {
    return 'Já existe um simulado canônico com esse código nesse ano.';
  }
  const codigo = bruto.match(/^([a-z_]+)(?::\s*|$)/);
  if (!codigo) return bruto;
  return MENSAGENS[codigo[1]] ?? (bruto.slice(codigo[0].length) || bruto);
}

function lancar(contexto: string, erro: unknown): never {
  Logger.error(`[services/admin/canonicos] ${contexto} falhou:`, erro);
  throw new Error(mensagemErroCanonico(erro));
}

export async function listarCanonicos(): Promise<Canonico[]> {
  const { data, error } = await supabase
    .from('simulados_canonicos')
    .select('id, codigo, ano, nome_interno, descricao, angoff_questoes, status')
    .order('ano', { ascending: false })
    .order('codigo');
  if (error) lancar('listar canônicos', error);

  return Promise.all(
    (data ?? []).map(async (c) => {
      // Contagem por canônico: uma lista única de questões passaria do limite de linhas da API.
      const { count, error: erroContagem } = await supabase
        .from('questoes_canonicas')
        .select('id', { count: 'exact', head: true })
        .eq('canonico_id', c.id);
      if (erroContagem) lancar('contar questões', erroContagem);
      return { ...c, status: c.status as StatusCanonico, questoes: count ?? 0 };
    }),
  );
}

export async function listarQuestoesCanonicas(canonicoId: string): Promise<QuestaoCanonica[]> {
  const { data, error } = await supabase
    .from('questoes_canonicas')
    .select('*')
    .eq('canonico_id', canonicoId)
    .order('numero');
  if (error) lancar('listar questões', error);
  return data ?? [];
}

export interface DadosCanonico {
  codigo: string;
  ano: number;
  nomeInterno: string;
  descricao: string | null;
  angoffQuestoes: number | null;
}

export async function criarCanonico(dados: DadosCanonico, questoes: NovaQuestaoCanonica[]): Promise<string> {
  const { data, error } = await supabase.rpc('admin_criar_canonico', {
    p_codigo: dados.codigo,
    p_ano: dados.ano,
    p_nome_interno: dados.nomeInterno,
    p_questoes: questoes as unknown as Json,
    p_descricao: dados.descricao ?? undefined,
    p_angoff_questoes: dados.angoffQuestoes ?? undefined,
  });
  if (error) lancar('admin_criar_canonico', error);
  return data as string;
}

export async function atualizarCanonico(id: string, dados: DadosCanonico): Promise<void> {
  // A RPC substitui todos os metadados; nulo é valor legítimo para descrição e Angoff.
  const { error } = await (supabase.rpc as CallableFunction)('admin_atualizar_canonico', {
    p_canonico_id: id,
    p_codigo: dados.codigo,
    p_ano: dados.ano,
    p_nome_interno: dados.nomeInterno,
    p_descricao: dados.descricao,
    p_angoff_questoes: dados.angoffQuestoes,
  });
  if (error) lancar('admin_atualizar_canonico', error);
}

export async function definirStatusCanonico(id: string, status: StatusCanonico): Promise<void> {
  const { error } = await supabase.rpc('admin_definir_status_canonico', { p_canonico_id: id, p_status: status });
  if (error) lancar('admin_definir_status_canonico', error);
}

export async function excluirCanonico(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_excluir_canonico', { p_canonico_id: id });
  if (error) lancar('admin_excluir_canonico', error);
}

export async function atualizarQuestaoCanonica(questaoId: string, campos: CamposQuestao): Promise<void> {
  const { error } = await supabase.rpc('admin_atualizar_questao_canonica', {
    p_questao_canonica_id: questaoId,
    p_campos: campos as Json,
  });
  if (error) lancar('admin_atualizar_questao_canonica', error);
}

export async function listarAplicacoes(canonicoId: string): Promise<AplicacaoCanonico[]> {
  const { data, error } = await supabase.rpc('admin_canonico_aplicacoes', { p_canonico_id: canonicoId });
  if (error) lancar('admin_canonico_aplicacoes', error);
  return data ?? [];
}

export interface NovaAplicacao {
  canonicoId: string;
  nome: string;
  descricao: string | null;
  duracaoMinutos: number;
  status: 'aguardando' | 'ativo' | 'encerrado';
  iesIds: string[];
  dataLiberacao: string | null;
  dataEncerramento: string | null;
  liberacaoDesempenho: 'imediato' | 'agendado' | 'ao_encerrar';
  dataLiberacaoDesempenho: string | null;
  modalidade: 'online' | 'presencial' | null;
  dataRealizacao: string | null;
  tipo: 'simulado_enamed' | 'trilha';
  modoTri: ModoTri;
  /** `null` = mesma ordem do canônico. */
  mapa: ItemMapa[] | null;
}

export async function criarSimuladoVinculado(a: NovaAplicacao): Promise<string> {
  const { data, error } = await supabase.rpc('admin_criar_simulado_vinculado', {
    p_canonico_id: a.canonicoId,
    p_nome: a.nome,
    p_descricao: a.descricao ?? undefined,
    p_duracao_minutos: a.duracaoMinutos,
    p_status: a.status,
    p_ies_ids: a.iesIds,
    p_data_liberacao: a.dataLiberacao ?? undefined,
    p_data_encerramento: a.dataEncerramento ?? undefined,
    p_liberacao_desempenho: a.liberacaoDesempenho,
    p_data_liberacao_desempenho: a.dataLiberacaoDesempenho ?? undefined,
    p_modalidade: a.modalidade ?? undefined,
    p_data_realizacao: a.dataRealizacao ?? undefined,
    p_type: a.tipo,
    p_modo_tri: a.modoTri,
    p_mapa: (a.mapa ?? undefined) as unknown as Json | undefined,
  });
  if (error) lancar('admin_criar_simulado_vinculado', error);
  return data as string;
}

/** `simuladoIds` nulo = todas as aplicações que existem hoje. */
export async function anularQuestaoCanonica(
  questaoId: string,
  simuladoIds: string[] | null,
): Promise<{ anuladas: number; jaAnuladas: number }> {
  const { data, error } = await supabase.rpc('admin_anular_questao_canonica', {
    p_questao_canonica_id: questaoId,
    p_simulado_ids: simuladoIds ?? undefined,
  });
  if (error) lancar('admin_anular_questao_canonica', error);
  const r = data as { anuladas?: unknown[]; ja_anuladas?: unknown[] } | null;
  return { anuladas: r?.anuladas?.length ?? 0, jaAnuladas: r?.ja_anuladas?.length ?? 0 };
}

/** Em quais aplicações a questão está anulada. */
export async function listarCopiasDaQuestao(
  questaoCanonicaId: string,
): Promise<Array<{ simulado_id: string; anulada: boolean }>> {
  const { data, error } = await supabase
    .from('questoes_simulado')
    .select('simulado_id, anulada')
    .eq('questao_canonica_id', questaoCanonicaId);
  if (error) lancar('listar cópias', error);
  return (data ?? []).map((q) => ({ simulado_id: q.simulado_id, anulada: !!q.anulada }));
}

/**
 * Troca o modo de TRI de uma aplicação. Escreve direto (política de admin da tabela); o gatilho
 * do banco recusa `angoff` sem Angoff e qualquer troca depois de haver resultado TRI.
 */
export async function definirModoTri(simuladoId: string, modo: ModoTri): Promise<void> {
  const { data, error } = await supabase
    .from('simulados_admin')
    .update({ modo_tri: modo })
    .eq('id', simuladoId)
    .select('id');
  if (error) lancar('definir modo de TRI', error);
  if (!data?.length) throw new Error('O modo de TRI não foi alterado: simulado não encontrado ou sem permissão.');
  await logAdminAction('alterar_modo_tri', null, { simulado_id: simuladoId, modo_tri: modo });
}

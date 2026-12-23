/** Sub-aba Canônicos: lista, status, aplicações de cada um e acesso às questões. */
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Archive, ChevronDown, ChevronRight, Edit2, Eye, Plus, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminTable,
  DangerZone,
  MonoValue,
  StatusPill,
  adminTableCellClass,
  adminTableHeadClass,
  type StatusPillVariant,
} from '@/experiences/admin/ui';
import { ROTULO_TRI, rotuloCanonico } from '@/features/simulados-canonicos/rotulos';
import {
  definirStatusCanonico,
  excluirCanonico,
  listarAplicacoes,
  listarCanonicos,
  type AplicacaoCanonico,
  type Canonico,
  type ModoTri,
  type StatusCanonico,
} from '@/services/admin/canonicos';
import EditarCanonicoDialog from './EditarCanonicoDialog';
import NovoCanonicoDialog from './NovoCanonicoDialog';
import QuestoesCanonicasDialog from './QuestoesCanonicasDialog';

const STATUS: Record<StatusCanonico, { variant: StatusPillVariant; label: string }> = {
  rascunho: { variant: 'amber', label: 'Rascunho' },
  publicado: { variant: 'emerald', label: 'Publicado' },
  arquivado: { variant: 'muted', label: 'Arquivado' },
};

export default function CanonicosTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [canonicos, setCanonicos] = useState<Canonico[] | null>(null);
  const [iesNomes, setIesNomes] = useState<Map<string, string>>(new Map());
  const [erro, setErro] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const [editando, setEditando] = useState<Canonico | null>(null);
  const [excluindo, setExcluindo] = useState<Canonico | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [aplicacoes, setAplicacoes] = useState<AplicacaoCanonico[] | null>(null);

  const carregar = useCallback(async () => {
    try {
      setErro(null);
      setCanonicos(await listarCanonicos());
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    carregar();
    supabase
      .from('ies')
      .select('id, nome')
      .then(({ data }) => setIesNomes(new Map((data ?? []).map((i) => [i.id, i.nome]))));
  }, [carregar]);

  const questoesDe = canonicos?.find((c) => c.id === searchParams.get('canonico')) ?? null;
  const abrirQuestoes = (id: string | null) =>
    setSearchParams(id ? { tab: 'canonicos', canonico: id } : { tab: 'canonicos' }, { replace: true });

  const alternarAplicacoes = async (id: string) => {
    if (aberto === id) {
      setAberto(null);
      return;
    }
    setAberto(id);
    setAplicacoes(null);
    try {
      setAplicacoes(await listarAplicacoes(id));
    } catch (e) {
      setAplicacoes([]);
      toast.error('Erro ao listar aplicações', { description: e instanceof Error ? e.message : String(e) });
    }
  };

  const mudarStatus = async (c: Canonico, status: StatusCanonico) => {
    try {
      await definirStatusCanonico(c.id, status);
      toast.success(`${rotuloCanonico(c)}: ${STATUS[status].label.toLowerCase()}`);
      carregar();
    } catch (e) {
      toast.error('Erro ao mudar o status', { description: e instanceof Error ? e.message : String(e) });
    }
  };

  const excluir = async () => {
    if (!excluindo) return;
    try {
      await excluirCanonico(excluindo.id);
      toast.success('Canônico excluído');
      carregar();
    } catch (e) {
      toast.error('Erro ao excluir', { description: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setNovo(true)}>
          <Plus className="mr-2 h-4 w-4" /> Novo canônico
        </Button>
      </div>

      {erro ? (
        <AdminError message={erro} onRetry={carregar} />
      ) : !canonicos ? (
        <AdminLoading rows={4} />
      ) : canonicos.length === 0 ? (
        <AdminEmpty title="Nenhum simulado canônico" description="Cadastre as questões uma vez e aplique em várias IES." />
      ) : (
        <AdminTable>
          <TableHeader>
            <TableRow>
              <TableHead className={adminTableHeadClass}>Canônico</TableHead>
              <TableHead className={adminTableHeadClass}>Questões</TableHead>
              <TableHead className={adminTableHeadClass}>Angoff</TableHead>
              <TableHead className={adminTableHeadClass}>Status</TableHead>
              <TableHead className={`${adminTableHeadClass} text-right`}>Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {canonicos.map((c) => (
              <Fragment key={c.id}>
                <TableRow>
                  <TableCell className={adminTableCellClass}>
                    <button
                      type="button"
                      className="flex items-center gap-1.5 text-left"
                      aria-expanded={aberto === c.id}
                      onClick={() => alternarAplicacoes(c.id)}
                    >
                      {aberto === c.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      <span>
                        <span className="font-medium">{rotuloCanonico(c)}</span>
                        <span className="block text-xs text-muted-foreground">{c.nome_interno}</span>
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className={adminTableCellClass}><MonoValue>{c.questoes}</MonoValue></TableCell>
                  <TableCell className={adminTableCellClass}>
                    {c.angoff_questoes ? <MonoValue>{c.angoff_questoes}</MonoValue> : <MonoValue muted>sem</MonoValue>}
                  </TableCell>
                  <TableCell className={adminTableCellClass}>
                    <StatusPill variant={STATUS[c.status].variant}>{STATUS[c.status].label}</StatusPill>
                  </TableCell>
                  <TableCell className={`${adminTableCellClass} text-right`}>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" title="Questões" onClick={() => abrirQuestoes(c.id)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" title="Editar dados e Angoff" onClick={() => setEditando(c)}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      {c.status === 'publicado' ? (
                        <Button variant="ghost" size="sm" title="Arquivar" onClick={() => mudarStatus(c, 'arquivado')}>
                          <Archive className="h-4 w-4" />
                        </Button>
                      ) : (
                        <Button variant="ghost" size="sm" title="Publicar" onClick={() => mudarStatus(c, 'publicado')}>
                          <Send className="h-4 w-4" />
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" title="Excluir" onClick={() => setExcluindo(c)}>
                        <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                {aberto === c.id && (
                  <TableRow>
                    <TableCell colSpan={5} className="bg-muted/30 px-10 py-3">
                      {!aplicacoes ? (
                        <AdminLoading rows={2} />
                      ) : aplicacoes.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Nenhuma aplicação ainda.</p>
                      ) : (
                        <ul className="space-y-2">
                          {aplicacoes.map((a) => (
                            <li key={a.simulado_id} className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="font-medium">{a.nome}</span>
                              <span className="text-xs text-muted-foreground">
                                {a.ies_ids.map((id) => iesNomes.get(id) ?? id).join(', ')}
                              </span>
                              <StatusPill variant={a.modo_tri === 'angoff' ? 'violet' : 'muted'}>
                                {ROTULO_TRI[a.modo_tri as ModoTri]}
                              </StatusPill>
                              {a.ordem_personalizada && <StatusPill variant="blue">Ordem própria</StatusPill>}
                              {a.tem_resultado_tri && <StatusPill variant="emerald">com resultado TRI</StatusPill>}
                              <span className="text-xs text-muted-foreground">
                                <MonoValue>{a.respondentes}</MonoValue> respondente(s)
                                {a.anuladas > 0 && <> · <MonoValue>{a.anuladas}</MonoValue> anulada(s)</>}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </AdminTable>
      )}

      {novo && (
        <NovoCanonicoDialog
          onOpenChange={setNovo}
          onVoltar={() => setNovo(false)}
          onSaved={() => {
            setNovo(false);
            carregar();
          }}
        />
      )}
      {editando && (
        <EditarCanonicoDialog
          canonico={editando}
          onOpenChange={(v) => !v && setEditando(null)}
          onSaved={() => {
            setEditando(null);
            carregar();
          }}
        />
      )}
      {questoesDe && <QuestoesCanonicasDialog canonico={questoesDe} onOpenChange={(v) => !v && abrirQuestoes(null)} />}

      <DangerZone
        open={excluindo !== null}
        onOpenChange={(v) => !v && setExcluindo(null)}
        level="medium"
        title={`Excluir ${excluindo ? rotuloCanonico(excluindo) : ''}`}
        impact="O canônico e as questões dele são apagados. Só é possível enquanto não houver aplicação."
        actionLabel="Excluir canônico"
        onConfirm={excluir}
      />
    </div>
  );
}

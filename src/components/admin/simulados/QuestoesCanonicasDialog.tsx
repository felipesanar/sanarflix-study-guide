/** Questões de um canônico: ver, corrigir (propaga) e anular por aplicação. */
import { useCallback, useEffect, useState } from 'react';
import { Ban, ChevronDown, ChevronUp, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AdminEmpty, AdminError, AdminLoading, MonoValue, StatusPill } from '@/experiences/admin/ui';
import { rotuloCanonico } from '@/features/simulados-canonicos/rotulos';
import {
  listarAplicacoes,
  listarQuestoesCanonicas,
  type AplicacaoCanonico,
  type Canonico,
  type QuestaoCanonica,
} from '@/services/admin/canonicos';
import { cn } from '@/lib/utils';
import AnularCanonicaDialog from './AnularCanonicaDialog';
import EditarQuestaoCanonica from './EditarQuestaoCanonica';

export interface QuestoesCanonicasDialogProps {
  canonico: Canonico;
  onOpenChange: (open: boolean) => void;
}

export default function QuestoesCanonicasDialog({ canonico, onOpenChange }: QuestoesCanonicasDialogProps) {
  const [questoes, setQuestoes] = useState<QuestaoCanonica[] | null>(null);
  const [aplicacoes, setAplicacoes] = useState<AplicacaoCanonico[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [expandida, setExpandida] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [anulando, setAnulando] = useState<QuestaoCanonica | null>(null);

  const carregar = useCallback(async () => {
    try {
      setErro(null);
      const [q, a] = await Promise.all([listarQuestoesCanonicas(canonico.id), listarAplicacoes(canonico.id)]);
      setQuestoes(q);
      setAplicacoes(a);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [canonico.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  return (
    <>
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle>Questões — {rotuloCanonico(canonico)}</DialogTitle>
            <DialogDescription>
              {aplicacoes.length === 0
                ? 'Ainda sem aplicação.'
                : `${aplicacoes.length} aplicação(ões). Correções valem para todas; gabarito e alternativas travam quando há respostas.`}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {erro ? (
              <AdminError message={erro} onRetry={carregar} />
            ) : !questoes ? (
              <AdminLoading rows={4} rowHeight="h-24" />
            ) : questoes.length === 0 ? (
              <AdminEmpty title="Nenhuma questão" description="Este canônico não tem questões." />
            ) : (
              <div className="space-y-3">
                {questoes.map((q) => {
                  const aberta = expandida === q.id;
                  return (
                    <div key={q.id} className="rounded-xl border p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <MonoValue className="text-sm font-semibold">Questão {q.numero}</MonoValue>
                          <StatusPill variant="emerald">Gab. {q.correta}</StatusPill>
                          {q.imagem && <StatusPill variant="muted">com imagem</StatusPill>}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditando(editando === q.id ? null : q.id)}
                          >
                            <Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar
                          </Button>
                          {aplicacoes.length > 0 && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="text-destructive hover:bg-destructive/10"
                              onClick={() => setAnulando(q)}
                            >
                              <Ban className="mr-1.5 h-3.5 w-3.5" /> Anular
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={aberta ? 'Recolher' : 'Expandir'}
                            onClick={() => setExpandida(aberta ? null : q.id)}
                          >
                            {aberta ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>

                      {editando === q.id ? (
                        <EditarQuestaoCanonica
                          questao={q}
                          onCancelar={() => setEditando(null)}
                          onSalva={() => {
                            setEditando(null);
                            carregar();
                          }}
                        />
                      ) : (
                        <>
                          <p className={cn('mt-2 text-sm', !aberta && 'line-clamp-2')}>{q.enunciado}</p>
                          {aberta && (
                            <div className="mt-3 space-y-1.5 border-t pt-3 text-sm">
                              {q.imagem && <img src={q.imagem} alt="Imagem do enunciado" className="max-h-60 rounded border" />}
                              {(['a', 'b', 'c', 'd', 'e'] as const).map((letra) => {
                                const valor = q[`alternativa_${letra}`];
                                if (!valor) return null;
                                const certa = q.correta === letra.toUpperCase();
                                return (
                                  <p key={letra} className={cn(certa && 'font-semibold text-emerald-600 dark:text-emerald-400')}>
                                    {/* A planilha costuma trazer a letra no próprio texto. */}
                                    {new RegExp(`^\\s*${letra}\\s*\\)`, 'i').test(valor) ? valor : `${letra.toUpperCase()}) ${valor}`}
                                  </p>
                                );
                              })}
                              {q.comentario && (
                                <p className="mt-2 rounded-md bg-muted/50 p-2 text-xs italic text-muted-foreground">{q.comentario}</p>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {anulando && (
        <AnularCanonicaDialog
          questao={anulando}
          aplicacoes={aplicacoes}
          onOpenChange={(aberto) => {
            if (!aberto) {
              setAnulando(null);
              carregar();
            }
          }}
        />
      )}
    </>
  );
}

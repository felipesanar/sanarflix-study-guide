/** Anulação a partir do canônico: em todas as aplicações que existem, ou só nas marcadas. */
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Checkbox } from '@/components/ui/checkbox';
import { AdminError, AdminLoading, DangerZone, MonoValue } from '@/experiences/admin/ui';
import {
  anularQuestaoCanonica,
  listarCopiasDaQuestao,
  type AplicacaoCanonico,
  type QuestaoCanonica,
} from '@/services/admin/canonicos';

export interface AnularCanonicaDialogProps {
  questao: QuestaoCanonica;
  aplicacoes: AplicacaoCanonico[];
  onOpenChange: (open: boolean) => void;
}

export default function AnularCanonicaDialog({ questao, aplicacoes, onOpenChange }: AnularCanonicaDialogProps) {
  const [anuladaEm, setAnuladaEm] = useState<Set<string> | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    listarCopiasDaQuestao(questao.id)
      .then((copias) => {
        if (cancelado) return;
        setAnuladaEm(new Set(copias.filter((c) => c.anulada).map((c) => c.simulado_id)));
        setMarcadas(new Set(copias.filter((c) => !c.anulada).map((c) => c.simulado_id)));
      })
      .catch((e) => !cancelado && setErro(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelado = true;
    };
  }, [questao.id]);

  const alternar = (id: string, marcada: boolean) =>
    setMarcadas((atual) => {
      const nova = new Set(atual);
      if (marcada) nova.add(id);
      else nova.delete(id);
      return nova;
    });

  const confirmar = async () => {
    // Lista explícita: o que o admin viu marcado é exatamente o que é anulado.
    const ids = [...marcadas];
    if (ids.length === 0) {
      toast.error('Marque ao menos uma aplicação.');
      throw new Error('nenhuma aplicação marcada');
    }
    try {
      const r = await anularQuestaoCanonica(questao.id, ids);
      toast.success('Questão anulada', { description: `${r.anuladas} aplicação(ões).` });
    } catch (e) {
      toast.error('Erro ao anular', { description: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  };

  return (
    <DangerZone
      open
      onOpenChange={onOpenChange}
      level="medium"
      title={`Anular a questão ${questao.numero}`}
      actionLabel={`Anular em ${marcadas.size} aplicação(ões)`}
      onConfirm={confirmar}
      impact={
        erro ? (
          <AdminError message={erro} />
        ) : !anuladaEm ? (
          <AdminLoading rows={2} />
        ) : aplicacoes.length === 0 ? (
          'Este canônico ainda não tem aplicação: não há onde anular.'
        ) : (
          <div className="space-y-2">
            <p>
              A questão sai da nota nas telas do aluno, e as respostas erradas já dadas ficam registradas como certas. Não dá
              para desfazer.
            </p>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2">
              {aplicacoes.map((a) => {
                const ja = anuladaEm.has(a.simulado_id);
                return (
                  <label key={a.simulado_id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={ja || marcadas.has(a.simulado_id)}
                      disabled={ja}
                      onCheckedChange={(c) => alternar(a.simulado_id, !!c)}
                    />
                    <span className="flex-1">{a.nome}</span>
                    <span className="text-xs text-muted-foreground">
                      {ja ? 'já anulada' : <><MonoValue>{a.respondentes}</MonoValue> respondente(s)</>}
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">Aplicações criadas depois não herdam a anulação.</p>
          </div>
        )
      }
    />
  );
}

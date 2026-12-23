/**
 * Simulado especial: a IES aplica as mesmas questões em outra ordem. O admin sobe a planilha da
 * prova dela, o sistema casa cada questão com o canônico e mostra o resultado antes de criar.
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminError, AdminLoading, MonoValue } from '@/experiences/admin/ui';
import { casarQuestoes, type Par, type QuestaoParaCasar, type Situacao } from '@/features/simulados-canonicos/casarQuestoes';
import { listarQuestoesCanonicas, type ItemMapa, type QuestaoCanonica } from '@/services/admin/canonicos';
import { cn } from '@/lib/utils';
import CampoPlanilha from './CampoPlanilha';
import type { ParsedFile } from './planilhaQuestoes';

const SITUACAO: Record<Situacao, string> = {
  ok: 'Confere',
  sem_par: 'Sem par: escolha a questão',
  repetida: 'Mesma questão em duas linhas',
  gabarito_diferente: 'Gabarito diferente',
  alternativas_trocadas: 'Alternativas em outra ordem',
};

const paraCasar = (q: {
  enunciado: string;
  alternativa_a: string;
  alternativa_b: string;
  alternativa_c: string;
  alternativa_d: string;
  alternativa_e: string | null;
  correta: string;
}, numero: number): QuestaoParaCasar => ({
  numero,
  enunciado: q.enunciado,
  alternativas: [q.alternativa_a, q.alternativa_b, q.alternativa_c, q.alternativa_d, q.alternativa_e],
  correta: q.correta,
});

export interface OrdemPropriaProps {
  canonicoId: string;
  /** `null` enquanto houver linha sem casar. */
  onMapa: (mapa: ItemMapa[] | null) => void;
}

export default function OrdemPropria({ canonicoId, onMapa }: OrdemPropriaProps) {
  const [canonicas, setCanonicas] = useState<QuestaoCanonica[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [escolhas, setEscolhas] = useState<Record<number, number | null>>({});
  const [verTodas, setVerTodas] = useState(false);

  useEffect(() => {
    let cancelado = false;
    setCanonicas(null);
    setErro(null);
    setEscolhas({});
    listarQuestoesCanonicas(canonicoId)
      .then((q) => !cancelado && setCanonicas(q))
      .catch((e) => !cancelado && setErro(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelado = true;
    };
  }, [canonicoId]);

  const casamento = useMemo(() => {
    if (!parsed || !canonicas) return null;
    return casarQuestoes(
      parsed.questoes.map((q) => paraCasar(q, q.numero_questao ?? q.ordem)),
      canonicas.map((q) => paraCasar(q, q.numero)),
      escolhas,
    );
  }, [parsed, canonicas, escolhas]);

  const mapa = casamento?.mapa ?? null;
  const chaveMapa = mapa ? JSON.stringify(mapa) : '';
  useEffect(() => {
    onMapa(mapa);
    // `chaveMapa` resume o conteúdo; `onMapa` é estável no chamador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveMapa]);

  if (erro) return <AdminError message={erro} />;
  if (!canonicas) return <AdminLoading rows={2} />;

  const pendentes = casamento?.pares.filter((p) => p.situacao !== 'ok') ?? [];
  const avisos = casamento?.pares.filter((p) => p.situacao === 'ok' && p.alternativaDifere) ?? [];
  const linhas: Par[] = casamento
    ? verTodas
      ? casamento.pares
      : casamento.pares.filter((p) => p.situacao !== 'ok' || p.alternativaDifere || p.manual)
    : [];

  return (
    <div className="space-y-3">
      <CampoPlanilha
        rotulo="Planilha da prova da IES (.xlsx) *"
        parsed={parsed}
        onParsed={(p) => {
          setParsed(p);
          setEscolhas({});
        }}
      />

      {casamento && (
        <div
          className={cn(
            'rounded-xl border p-3 text-sm',
            casamento.mapa ? 'border-emerald-300 bg-emerald-500/10' : 'border-red-300 bg-red-500/10',
          )}
        >
          <p className="flex items-center gap-2 font-medium">
            {casamento.mapa ? (
              <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
            )}
            {casamento.pares.length - pendentes.length} de {casamento.pares.length} questões casadas
            {pendentes.length > 0 && ` — ${pendentes.length} impedem a criação`}
          </p>
          {casamento.problemas.map((p) => (
            <p key={p} className="mt-1 text-xs">{p}</p>
          ))}
          {avisos.length > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              {avisos.length} com texto de alternativa diferente (não impede; vale o texto do canônico).
            </p>
          )}
          <Button type="button" variant="ghost" size="sm" className="mt-1 h-7 px-2 text-xs" onClick={() => setVerTodas((v) => !v)}>
            {verTodas ? 'Mostrar só as que pedem atenção' : 'Ver a ordem completa'}
          </Button>
        </div>
      )}

      {linhas.length > 0 && (
        <div className="max-h-64 overflow-auto rounded-xl border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-background text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Nº na IES</th>
                <th className="px-3 py-2">Nº no canônico</th>
                <th className="px-3 py-2">Semelhança</th>
                <th className="px-3 py-2">Situação</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((p) => (
                <tr key={p.numeroAplicacao} className="border-t">
                  <td className="px-3 py-1.5"><MonoValue>{p.numeroAplicacao}</MonoValue></td>
                  <td className="px-3 py-1.5">
                    <select
                      aria-label={`Questão do canônico para a ${p.numeroAplicacao}`}
                      className="w-52 rounded-md border bg-background px-2 py-1"
                      value={p.numeroCanonico ?? ''}
                      onChange={(e) =>
                        setEscolhas((atual) => ({
                          ...atual,
                          [p.numeroAplicacao]: e.target.value ? Number(e.target.value) : null,
                        }))
                      }
                    >
                      <option value="">—</option>
                      {canonicas.map((c) => (
                        <option key={c.id} value={c.numero}>
                          {c.numero} · {c.enunciado.slice(0, 60)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-1.5"><MonoValue>{Math.floor(p.semelhanca * 100)}%</MonoValue></td>
                  <td className={cn('px-3 py-1.5', p.situacao !== 'ok' && 'font-medium text-destructive')}>
                    {SITUACAO[p.situacao]}
                    {p.situacao === 'ok' && p.alternativaDifere && ' (texto de alternativa difere)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

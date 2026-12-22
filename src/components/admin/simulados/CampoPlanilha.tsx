/** Campo de envio da planilha de questões, com o relatório das imagens embutidas. */
import { useState } from 'react';
import { AlertCircle, CheckCircle, Download, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { MonoValue } from '@/experiences/admin/ui';
import { cn } from '@/lib/utils';
import { baixarModeloPlanilha, lerPlanilhaQuestoes, totalImagensVinculadas, type ParsedFile } from './planilhaQuestoes';

const colIdxToLetter = (idx: number): string => {
  if (idx < 0) return '?';
  let n = idx;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
};

export interface CampoPlanilhaProps {
  rotulo: string;
  parsed: ParsedFile | null;
  onParsed: (parsed: ParsedFile | null, nomeArquivo: string) => void;
  /** Só quando a planilha também leva imagens (avulso e canônico). */
  imagens?: { ignorarAviso: boolean; onIgnorarAviso: (ignorar: boolean) => void };
}

export default function CampoPlanilha({ rotulo, parsed, onParsed, imagens }: CampoPlanilhaProps) {
  const [parsing, setParsing] = useState(false);
  const [progresso, setProgresso] = useState(0);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParsing(true);
    setProgresso(10);
    imagens?.onIgnorarAviso(false);
    try {
      const resultado = await lerPlanilhaQuestoes(file, setProgresso);
      onParsed(resultado, file.name.replace(/\.xlsx?$/i, ''));
      const total = totalImagensVinculadas(resultado.imageStats);
      if (imagens && total > 0) {
        toast.success('Imagens detectadas', { description: `${total} imagem(ns) vinculada(s) às questões.` });
      }
    } catch (err) {
      toast.error('Erro ao processar arquivo', { description: err instanceof Error ? err.message : String(err) });
      onParsed(null, '');
    } finally {
      setParsing(false);
      setProgresso(0);
    }
  };

  const stats = imagens ? parsed?.imageStats : undefined;
  const vinculadas = stats ? totalImagensVinculadas(stats) : 0;
  const sobraram = !!stats && stats.totalMedia > 0 && vinculadas < stats.totalMedia;
  const todasFalharam = !!stats && stats.totalMedia > 0 && vinculadas === 0;

  return (
    <div className="space-y-2">
      <Label>{rotulo}</Label>
      <div className="rounded-xl border-2 border-dashed p-6 text-center">
        <Upload className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
        <p className="mb-3 text-sm text-muted-foreground">Arraste um arquivo .xlsx ou clique para selecionar</p>
        <div className="flex flex-col items-center gap-2">
          <Input type="file" accept=".xlsx,.xls" aria-label={rotulo} onChange={handleFileChange} disabled={parsing} className="max-w-xs cursor-pointer" />
          <Button type="button" variant="outline" size="sm" onClick={baixarModeloPlanilha} className="gap-2">
            <Download className="h-4 w-4" /> Baixar arquivo modelo
          </Button>
        </div>
        {parsing && (
          <div className="mt-4 space-y-1.5">
            <Progress value={progresso} />
            <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Processando arquivo…
            </p>
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Colunas obrigatórias: numero, Grande Área, Especialidade, Tema, Enunciado, Alternativa A–E (E opcional), Gabarito,
        Comentário.
        {imagens &&
          ' Imagens coladas nas colunas de enunciado/comentário são extraídas automaticamente — se alguma não puder ser vinculada a uma questão, você verá um aviso abaixo antes de poder salvar (nenhuma imagem é perdida em silêncio).'}
      </p>

      {stats && stats.totalMedia > 0 && (
        <div
          className={cn(
            'rounded-xl border p-3 text-sm',
            todasFalharam
              ? 'border-red-300 bg-red-500/10'
              : sobraram
                ? 'border-amber-300 bg-amber-500/10'
                : 'border-emerald-300 bg-emerald-500/10',
          )}
        >
          <p className="flex items-center gap-2 font-medium">
            {sobraram ? (
              <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            ) : (
              <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            )}
            {vinculadas} de {stats.totalMedia} imagem(ns) vinculada(s)
            {sobraram && ` — ${stats.totalMedia - vinculadas} ficará(ão) de fora`}
          </p>
          {sobraram && (
            <p className="mt-1 text-xs text-muted-foreground">
              Colunas testadas — enunciado: [{parsed?.imageColCandidates.enunciado.map(colIdxToLetter).join(', ')}], comentário: [
              {parsed?.imageColCandidates.comentario.map(colIdxToLetter).join(', ')}]. Cole a imagem na mesma linha da questão,
              na coluna do enunciado/comentário, com a coluna “numero” preenchida.
            </p>
          )}
          {todasFalharam && (
            <label className="mt-2 flex items-start gap-2 text-xs">
              <Checkbox checked={imagens!.ignorarAviso} onCheckedChange={(c) => imagens!.onIgnorarAviso(!!c)} className="mt-0.5" />
              <span>Entendo e quero criar o simulado sem essas imagens (posso anexá-las manualmente depois).</span>
            </label>
          )}
        </div>
      )}

      {parsed && (
        <p className="text-sm text-muted-foreground">
          <MonoValue>{parsed.questoes.length}</MonoValue> questão(ões) carregada(s) da planilha.
        </p>
      )}
    </div>
  );
}

/** A planilha tem imagens e nenhuma foi vinculada: o admin precisa aceitar antes de salvar. */
export function imagensBloqueiam(parsed: ParsedFile | null, ignorarAviso: boolean): boolean {
  if (!parsed) return false;
  const { totalMedia } = parsed.imageStats;
  return totalMedia > 0 && totalImagensVinculadas(parsed.imageStats) === 0 && !ignorarAviso;
}

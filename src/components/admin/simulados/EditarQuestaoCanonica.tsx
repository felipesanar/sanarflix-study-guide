/** Formulário de uma questão canônica. A correção vale para todas as aplicações. */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  atualizarQuestaoCanonica,
  type CamposQuestao,
  type QuestaoCanonica,
} from '@/services/admin/canonicos';
import { compressBase64Image } from '@/utils/xlsxImageExtractor';
import { uploadSimuladoImages, type ImageSlot, type ImageUploadInput } from './planilhaQuestoes';

const TEXTOS = [
  'enunciado',
  'alternativa_a',
  'alternativa_b',
  'alternativa_c',
  'alternativa_d',
  'alternativa_e',
  'correta',
  'comentario',
  'grande_area',
  'especialidade',
  'tema',
  'competencia',
] as const;

/** Vazio vira nulo nestes; os demais são obrigatórios ou texto livre. */
const ANULAVEIS = new Set<string>(['alternativa_e', 'comentario']);

const IMAGENS: Array<{ campo: 'imagem' | 'imagem_2' | 'imagem_comentario'; slot: ImageSlot; rotulo: string }> = [
  { campo: 'imagem', slot: 'enunciado', rotulo: 'Imagem do enunciado' },
  { campo: 'imagem_2', slot: 'enunciado2', rotulo: 'Imagem 2 do enunciado' },
  { campo: 'imagem_comentario', slot: 'comentario', rotulo: 'Imagem do comentário' },
];

function lerArquivo(file: File): Promise<{ base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve({ base64: String(leitor.result).split(',')[1] ?? '', mime: file.type });
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(file);
  });
}

export interface EditarQuestaoCanonicaProps {
  questao: QuestaoCanonica;
  onCancelar: () => void;
  onSalva: () => void;
}

export default function EditarQuestaoCanonica({ questao, onCancelar, onSalva }: EditarQuestaoCanonicaProps) {
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(TEXTOS.map((c) => [c, questao[c] ?? ''])),
  );
  const [remover, setRemover] = useState<Set<string>>(new Set());
  const [novas, setNovas] = useState<Partial<Record<ImageSlot, File>>>({});
  const [saving, setSaving] = useState(false);

  const campo = (nome: string) => ({
    id: `q-${questao.id}-${nome}`,
    value: form[nome],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [nome]: e.target.value })),
  });
  const rotulo = (nome: string, texto: string) => <Label htmlFor={`q-${questao.id}-${nome}`} className="text-xs">{texto}</Label>;

  const obrigatoriosOk = ['enunciado', 'alternativa_a', 'alternativa_b', 'alternativa_c', 'alternativa_d'].every(
    (c) => form[c].trim() !== '',
  ) && (form.correta !== 'E' || form.alternativa_e.trim() !== '');

  const salvar = async () => {
    setSaving(true);
    try {
      const mudou: Record<string, string | null> = {};
      for (const c of TEXTOS) {
        const novo = ANULAVEIS.has(c) && form[c].trim() === '' ? null : form[c];
        const antes = questao[c] ?? (ANULAVEIS.has(c) ? null : '');
        if (novo !== antes) mudou[c] = novo;
      }
      for (const img of IMAGENS) {
        if (remover.has(img.campo) && !novas[img.slot]) mudou[img.campo] = null;
      }
      // O texto vai antes das imagens: se o banco recusar (ex.: gabarito travado), nenhum
      // arquivo terá sido sobrescrito.
      if (Object.keys(mudou).length > 0) await atualizarQuestaoCanonica(questao.id, mudou as CamposQuestao);

      const envio: ImageUploadInput[] = [];
      for (const img of IMAGENS) {
        const arquivo = novas[img.slot];
        if (!arquivo) continue;
        const lido = await lerArquivo(arquivo);
        const comprimida = await compressBase64Image(lido.base64, lido.mime);
        envio.push({ ordem: questao.numero, slot: img.slot, data: comprimida.base64, mime: comprimida.mimeType });
      }
      if (envio.length > 0) {
        const r = await uploadSimuladoImages({ canonico_id: questao.canonico_id }, envio);
        if (r.fatalError || r.partialErrors.length > 0) {
          throw new Error(`O texto foi salvo, mas a imagem não subiu: ${r.fatalError ?? r.partialErrors[0].message}`);
        }
        const urls = r.urlsByOrdem[questao.numero] ?? {};
        await atualizarQuestaoCanonica(questao.id, {
          ...(urls.enunciado && { imagem: urls.enunciado }),
          ...(urls.enunciado2 && { imagem_2: urls.enunciado2 }),
          ...(urls.comentario && { imagem_comentario: urls.comentario }),
        });
      }
      toast.success(`Questão ${questao.numero} salva`);
      onSalva();
    } catch (err) {
      toast.error('Erro ao salvar a questão', { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 space-y-3 border-t pt-3">
      <div className="space-y-1">
        {rotulo('enunciado', 'Enunciado')}
        <Textarea rows={5} {...campo('enunciado')} />
      </div>
      {(['a', 'b', 'c', 'd', 'e'] as const).map((letra) => (
        <div key={letra} className="space-y-1">
          {rotulo(`alternativa_${letra}`, `Alternativa ${letra.toUpperCase()}`)}
          <Input {...campo(`alternativa_${letra}`)} />
        </div>
      ))}
      <div className="space-y-1">
        {rotulo('correta', 'Gabarito')}
        <select className="block rounded-md border bg-background px-3 py-2 text-sm" {...campo('correta')}>
          {['A', 'B', 'C', 'D', 'E'].map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        {rotulo('comentario', 'Comentário')}
        <Textarea rows={3} {...campo('comentario')} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">{rotulo('grande_area', 'Grande área')}<Input {...campo('grande_area')} /></div>
        <div className="space-y-1">{rotulo('especialidade', 'Especialidade')}<Input {...campo('especialidade')} /></div>
        <div className="space-y-1">{rotulo('tema', 'Tema')}<Input {...campo('tema')} /></div>
      </div>

      {IMAGENS.map((img) => {
        const atual = questao[img.campo];
        const removida = remover.has(img.campo);
        return (
          <div key={img.campo} className="space-y-1">
            <Label className="text-xs">{img.rotulo}</Label>
            <div className="flex flex-wrap items-center gap-3">
              {atual && !removida && <img src={atual} alt={img.rotulo} className="h-16 rounded border object-contain" />}
              <Input
                type="file"
                accept="image/*"
                aria-label={img.rotulo}
                className="max-w-xs cursor-pointer text-xs"
                onChange={(e) => setNovas((n) => ({ ...n, [img.slot]: e.target.files?.[0] }))}
              />
              {atual && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setRemover((r) => {
                      const novo = new Set(r);
                      if (removida) novo.delete(img.campo);
                      else novo.add(img.campo);
                      return novo;
                    })
                  }
                >
                  {removida ? 'Manter' : 'Remover'}
                </Button>
              )}
            </div>
          </div>
        );
      })}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancelar} disabled={saving}>
          Cancelar
        </Button>
        <Button type="button" size="sm" onClick={salvar} disabled={saving || !obrigatoriosOk}>
          {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          Salvar questão
        </Button>
      </div>
    </div>
  );
}

/** Cadastro de um simulado canônico: questões uma vez, sem IES nem datas. */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  atualizarQuestaoCanonica,
  criarCanonico,
  definirStatusCanonico,
  listarQuestoesCanonicas,
  mensagemErroCanonico,
  type NovaQuestaoCanonica,
} from '@/services/admin/canonicos';
import CampoPlanilha, { imagensBloqueiam } from './CampoPlanilha';
import { imagensParaEnvio, uploadSimuladoImages, type ParsedFile, type Questao } from './planilhaQuestoes';

export interface NovoCanonicoDialogProps {
  onOpenChange: (open: boolean) => void;
  onVoltar: () => void;
  onSaved: () => void;
}

const numeroDe = (q: Questao) => q.numero_questao ?? q.ordem;

const paraCanonica = (q: Questao): NovaQuestaoCanonica => ({
  numero: numeroDe(q),
  enunciado: q.enunciado,
  alternativa_a: q.alternativa_a,
  alternativa_b: q.alternativa_b,
  alternativa_c: q.alternativa_c,
  alternativa_d: q.alternativa_d,
  alternativa_e: q.alternativa_e,
  correta: q.correta,
  comentario: q.comentario,
  grande_area: q.grande_area ?? '',
  especialidade: q.especialidade ?? '',
  tema: q.tema ?? '',
  competencia: q.competencia ?? '',
});

/** Sobe as imagens para `canonicos/{id}/` e grava as URLs nas questões. Devolve o que falhou. */
async function anexarImagens(canonicoId: string, questoes: Questao[]): Promise<string | null> {
  const imagens = imagensParaEnvio(questoes, numeroDe);
  if (imagens.length === 0) return null;
  const { urlsByOrdem, partialErrors, fatalError } = await uploadSimuladoImages({ canonico_id: canonicoId }, imagens);
  if (fatalError) return fatalError;

  const ids = new Map((await listarQuestoesCanonicas(canonicoId)).map((q) => [q.numero, q.id]));
  for (const [numero, urls] of Object.entries(urlsByOrdem)) {
    const id = ids.get(Number(numero));
    if (!id) continue;
    await atualizarQuestaoCanonica(id, {
      ...(urls.enunciado && { imagem: urls.enunciado }),
      ...(urls.enunciado2 && { imagem_2: urls.enunciado2 }),
      ...(urls.comentario && { imagem_comentario: urls.comentario }),
    });
  }
  return partialErrors.length > 0 ? `${partialErrors.length} imagem(ns) falharam` : null;
}

export default function NovoCanonicoDialog({ onOpenChange, onVoltar, onSaved }: NovoCanonicoDialogProps) {
  const [codigo, setCodigo] = useState('');
  const [ano, setAno] = useState(String(new Date().getFullYear()));
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [semAngoff, setSemAngoff] = useState(false);
  const [angoff, setAngoff] = useState('');
  const [publicar, setPublicar] = useState(true);
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [ignorarAviso, setIgnorarAviso] = useState(false);
  const [saving, setSaving] = useState(false);

  const total = parsed?.questoes.length ?? 0;
  const numeros = new Set(parsed?.questoes.map(numeroDe));
  const numeracaoOk = !!parsed && numeros.size === total && parsed.questoes.every((_, i) => numeros.has(i + 1));
  const angoffNumero = Number(angoff);
  const angoffOk = semAngoff || (Number.isInteger(angoffNumero) && angoffNumero >= 1 && (!total || angoffNumero <= total));
  const anoNumero = Number(ano);

  const canSave =
    !saving &&
    codigo.trim() !== '' &&
    nome.trim() !== '' &&
    Number.isInteger(anoNumero) &&
    anoNumero >= 2024 &&
    anoNumero <= 2100 &&
    numeracaoOk &&
    angoffOk &&
    !imagensBloqueiam(parsed, ignorarAviso);

  const salvar = async () => {
    if (!canSave || !parsed) return;
    setSaving(true);
    let id: string;
    try {
      id = await criarCanonico(
        {
          codigo: codigo.trim(),
          ano: anoNumero,
          nomeInterno: nome.trim(),
          descricao: descricao.trim() || null,
          angoffQuestoes: semAngoff ? null : angoffNumero,
        },
        parsed.questoes.map(paraCanonica),
      );
    } catch (err) {
      toast.error('Erro ao criar o canônico', { description: mensagemErroCanonico(err) });
      setSaving(false);
      return;
    }

    // Daqui em diante o canônico já existe: qualquer falha deixa-o em rascunho, na aba Canônicos.
    try {
      const falha = await anexarImagens(id, parsed.questoes);
      if (falha) {
        toast.error('Canônico salvo como rascunho: imagens incompletas', {
          description: `${falha}. Anexe pela aba Canônicos e publique.`,
        });
      } else {
        if (publicar) await definirStatusCanonico(id, 'publicado');
        toast.success('Simulado canônico criado', { description: `${total} questões.` });
      }
    } catch (err) {
      toast.error('Canônico salvo como rascunho', { description: mensagemErroCanonico(err) });
    } finally {
      setSaving(false);
    }
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>Novo simulado canônico</DialogTitle>
          <DialogDescription>
            As questões e o Angoff ficam aqui. As IES recebem aplicações criadas a partir dele.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          <CampoPlanilha
            rotulo="Planilha de questões (.xlsx) *"
            parsed={parsed}
            onParsed={(p) => setParsed(p)}
            imagens={{ ignorarAviso, onIgnorarAviso: setIgnorarAviso }}
          />
          {parsed && !numeracaoOk && (
            <p className="text-xs text-destructive">A coluna "numero" precisa ir de 1 a {total}, sem falhas.</p>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="canonico-codigo">Código *</Label>
              <Input id="canonico-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Ex: C" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="canonico-ano">Ano *</Label>
              <Input id="canonico-ano" type="number" value={ano} onChange={(e) => setAno(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="canonico-nome">Nome interno *</Label>
            <Input id="canonico-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Simulado C 2026" />
            <p className="text-xs text-muted-foreground">Só o admin vê. Alunos e gestores veem o nome de cada aplicação.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="canonico-descricao">Descrição</Label>
            <Textarea id="canonico-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </div>

          <div className="space-y-2 border-t pt-4">
            <Label htmlFor="canonico-angoff">Angoff (acertos esperados do aluno limítrofe)</Label>
            <Input
              id="canonico-angoff"
              type="number"
              min={1}
              className="max-w-[160px]"
              value={angoff}
              disabled={semAngoff}
              onChange={(e) => setAngoff(e.target.value)}
              placeholder={total ? `1 a ${total}` : 'Ex: 65'}
            />
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox checked={semAngoff} onCheckedChange={(c) => setSemAngoff(!!c)} />
              Sem Angoff (dá para preencher depois, enquanto nenhuma aplicação tiver resultado TRI)
            </label>
            {!angoffOk && angoff !== '' && (
              <p className="text-xs text-destructive">O Angoff precisa ser um inteiro entre 1 e o número de questões.</p>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={publicar} onCheckedChange={(c) => setPublicar(!!c)} />
            Publicar ao salvar (só canônico publicado aceita aplicações)
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t px-6 py-4">
          <Button type="button" variant="ghost" className="mr-auto" onClick={onVoltar} disabled={saving}>
            Voltar
          </Button>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button type="button" onClick={salvar} disabled={!canSave}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar canônico
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

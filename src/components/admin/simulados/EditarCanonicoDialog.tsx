/** Metadados e Angoff de um canônico. */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { rotuloCanonico } from '@/features/simulados-canonicos/rotulos';
import { atualizarCanonico, type Canonico } from '@/services/admin/canonicos';

export interface EditarCanonicoDialogProps {
  canonico: Canonico;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export default function EditarCanonicoDialog({ canonico, onOpenChange, onSaved }: EditarCanonicoDialogProps) {
  const [codigo, setCodigo] = useState(canonico.codigo);
  const [ano, setAno] = useState(String(canonico.ano));
  const [nome, setNome] = useState(canonico.nome_interno);
  const [descricao, setDescricao] = useState(canonico.descricao ?? '');
  const [angoff, setAngoff] = useState(canonico.angoff_questoes ? String(canonico.angoff_questoes) : '');
  const [saving, setSaving] = useState(false);

  const angoffNumero = angoff.trim() === '' ? null : Number(angoff);
  const angoffOk =
    angoffNumero === null || (Number.isInteger(angoffNumero) && angoffNumero >= 1 && angoffNumero <= canonico.questoes);
  const canSave = !saving && codigo.trim() !== '' && nome.trim() !== '' && Number(ano) >= 2024 && angoffOk;

  const salvar = async () => {
    setSaving(true);
    try {
      await atualizarCanonico(canonico.id, {
        codigo: codigo.trim(),
        ano: Number(ano),
        nomeInterno: nome.trim(),
        descricao: descricao.trim() || null,
        angoffQuestoes: angoffNumero,
      });
      toast.success('Canônico atualizado');
      onSaved();
    } catch (err) {
      toast.error('Erro ao salvar o canônico', { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar {rotuloCanonico(canonico)}</DialogTitle>
          <DialogDescription>O Angoff trava quando alguma aplicação tem resultado TRI.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="editar-codigo">Código *</Label>
              <Input id="editar-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editar-ano">Ano *</Label>
              <Input id="editar-ano" type="number" value={ano} onChange={(e) => setAno(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="editar-nome">Nome interno *</Label>
            <Input id="editar-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="editar-descricao">Descrição</Label>
            <Textarea id="editar-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="editar-angoff">Angoff (1 a {canonico.questoes}; vazio = sem Angoff)</Label>
            <Input id="editar-angoff" type="number" className="max-w-[160px]" value={angoff} onChange={(e) => setAngoff(e.target.value)} />
            {!angoffOk && <p className="text-xs text-destructive">Use um inteiro entre 1 e {canonico.questoes}.</p>}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" onClick={salvar} disabled={!canSave}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

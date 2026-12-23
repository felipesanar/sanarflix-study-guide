import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { opcoesTri } from '@/features/simulados-canonicos/rotulos';
import type { Canonico, ModoTri } from '@/services/admin/canonicos';

export interface SeletorTriProps {
  value: ModoTri;
  onChange: (modo: ModoTri) => void;
  /** Nulo em simulado avulso ou legado. */
  canonico: Canonico | null;
}

export default function SeletorTri({ value, onChange, canonico }: SeletorTriProps) {
  const opcoes = opcoesTri(canonico);
  const motivo = opcoes.find((o) => o.motivo)?.motivo;
  return (
    <div className="space-y-2">
      <Label htmlFor="simulado-tri">TRI</Label>
      <Select value={value} onValueChange={(v) => onChange(v as ModoTri)}>
        <SelectTrigger id="simulado-tri" className="max-w-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opcoes.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {motivo && <p className="text-xs text-muted-foreground">{motivo}</p>}
    </div>
  );
}

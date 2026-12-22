import type { Canonico, ModoTri } from '@/services/admin/canonicos';

/**
 * Entrada em produção dos canônicos. Simulado sem canônico criado antes disto é "Legado";
 * depois, "Avulso". O banco não guarda essa diferença.
 */
export const CORTE_LEGADO = '2026-12-22T17:19:00Z';

export const rotuloCanonico = (c: Pick<Canonico, 'codigo' | 'ano'>) => `${c.codigo}/${c.ano}`;

export function rotuloOrigem(
  simulado: { canonico_id?: string | null; ordem_personalizada?: boolean; created_at: string },
  canonico?: Pick<Canonico, 'codigo' | 'ano'>,
): string {
  if (simulado.canonico_id) {
    const base = canonico ? rotuloCanonico(canonico) : 'Canônico';
    return simulado.ordem_personalizada ? `${base} · Especial` : base;
  }
  return new Date(simulado.created_at) < new Date(CORTE_LEGADO) ? 'Legado' : 'Avulso';
}

export const ROTULO_TRI: Record<ModoTri, string> = {
  angoff: 'TRI · Angoff',
  sem_angoff: 'TRI · sem Angoff',
  nenhum: 'Sem TRI',
};

export interface OpcaoTri {
  value: ModoTri;
  label: string;
  disabled?: boolean;
  motivo?: string;
}

/** `canonico` nulo = simulado avulso ou legado, onde não existe Angoff. */
export function opcoesTri(
  canonico: Pick<Canonico, 'codigo' | 'ano' | 'angoff_questoes'> | null,
): OpcaoTri[] {
  const base: OpcaoTri[] = [
    { value: 'sem_angoff', label: 'Sem Angoff (escala atual)' },
    { value: 'nenhum', label: 'Não aplicar' },
  ];
  if (!canonico) return base;
  const angoff = canonico.angoff_questoes;
  return [
    angoff
      ? { value: 'angoff', label: `Com Angoff (${rotuloCanonico(canonico)}: ${angoff} questões)` }
      : { value: 'angoff', label: 'Com Angoff', disabled: true, motivo: 'Este canônico não tem Angoff.' },
    ...base,
  ];
}

export const modoTriPadrao = (canonico: Pick<Canonico, 'angoff_questoes'> | null): ModoTri =>
  canonico?.angoff_questoes ? 'angoff' : 'sem_angoff';

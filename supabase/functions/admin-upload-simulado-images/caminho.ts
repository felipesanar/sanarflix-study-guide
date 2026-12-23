// Onde cada imagem é gravada no bucket. Sem imports remotos, para ser testável fora do Deno.

export type Slot = 'enunciado' | 'enunciado2' | 'comentario';

/** Dono das imagens: uma aplicação avulsa/legada ou um simulado canônico. */
export type Alvo = { tipo: 'simulado' | 'canonico'; id: string };

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/webp': 'webp',
};

/** `null` quando o corpo não traz exatamente um dono. */
export function alvoDoCorpo(corpo: { simulado_id?: string; canonico_id?: string }): Alvo | null {
  const { simulado_id, canonico_id } = corpo;
  if (simulado_id && !canonico_id) return { tipo: 'simulado', id: simulado_id };
  if (canonico_id && !simulado_id) return { tipo: 'canonico', id: canonico_id };
  return null;
}

/**
 * `ordem` é o número da questão. No canônico as aplicações vinculadas apontam para o mesmo
 * arquivo, então nada é reenviado por aplicação.
 */
export function caminhoImagem(alvo: Alvo, ordem: number, slot: Slot, mime: string): string {
  const pasta = alvo.tipo === 'canonico' ? `canonicos/${alvo.id}` : alvo.id;
  return `${pasta}/${ordem}_${slot}.${EXT_BY_MIME[mime] ?? 'png'}`;
}

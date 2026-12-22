/**
 * Casa a planilha de uma IES (mesmas questões, outra ordem) com o simulado canônico, pelo texto.
 * A planilha só serve para descobrir a ordem: o conteúdo gravado é sempre o do canônico.
 */
import type { ItemMapa } from '@/services/admin/canonicos';

export interface QuestaoParaCasar {
  numero: number;
  enunciado: string;
  /** A a E, na ordem. */
  alternativas: Array<string | null | undefined>;
  correta: string;
}

export type Situacao = 'ok' | 'sem_par' | 'repetida' | 'gabarito_diferente' | 'alternativas_trocadas';

export interface Par {
  numeroAplicacao: number;
  numeroCanonico: number | null;
  /** 0 a 1. */
  semelhanca: number;
  situacao: Situacao;
  /** Algum texto de alternativa difere além da formatação (não bloqueia). */
  alternativaDifere: boolean;
  manual: boolean;
}

export interface Casamento {
  pares: Par[];
  /** Preenchido só quando tudo casa um para um. */
  mapa: ItemMapa[] | null;
  /** Impedimentos que não são de uma linha só. */
  problemas: string[];
}

/** Abaixo disto a linha fica sem par e o admin escolhe. */
const LIMIAR = 0.8;
const TAMANHO_GRAMA = 4;

/**
 * Tira espaços, acentos e pontuação, mas preserva o que muda o sentido numa questão médica:
 * comparadores, sinais, porcentagem, barra e o separador decimal ("1,5" não é "15").
 */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '')
    .replace(/≠/g, '<>')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[–—−]/g, '-')
    .replace(/(\d)[.,](?=\d)/g, '$1#')
    .replace(/[^\p{L}\p{N}<>=≤≥+\-%/#]/gu, '');
}

/** Como `normalizar`, ignorando o prefixo "B)" quando a letra é a da própria posição. */
function normalizarAlternativa(texto: string | null | undefined, posicao: number): string {
  const letra = 'abcde'[posicao];
  const semPrefixo = (texto ?? '').replace(new RegExp(`^\\s*\\(?${letra}\\s*[).:-]\\s+`, 'i'), '');
  return normalizar(semPrefixo);
}

function gramas(texto: string): Map<string, number> {
  const mapa = new Map<string, number>();
  const fim = Math.max(texto.length - TAMANHO_GRAMA + 1, texto ? 1 : 0);
  for (let i = 0; i < fim; i++) {
    const g = texto.slice(i, i + TAMANHO_GRAMA);
    mapa.set(g, (mapa.get(g) ?? 0) + 1);
  }
  return mapa;
}

/** Coeficiente de Dice sobre os gramas. */
function dice(a: Map<string, number>, b: Map<string, number>): number {
  let totalA = 0;
  let totalB = 0;
  let comuns = 0;
  for (const n of a.values()) totalA += n;
  for (const n of b.values()) totalB += n;
  if (totalA + totalB === 0) return 1;
  for (const [g, n] of a) comuns += Math.min(n, b.get(g) ?? 0);
  return (2 * comuns) / (totalA + totalB);
}

function preparar(q: QuestaoParaCasar) {
  const alternativas = [0, 1, 2, 3, 4].map((i) => normalizarAlternativa(q.alternativas[i], i));
  return {
    q,
    alternativas,
    enunciado: gramas(normalizar(q.enunciado)),
    // Ordenadas: alternativas embaralhadas ainda identificam a mesma questão.
    conjunto: gramas([...alternativas].sort().join('|')),
  };
}

export function casarQuestoes(
  planilha: QuestaoParaCasar[],
  canonicas: QuestaoParaCasar[],
  escolhas: Record<number, number | null> = {},
): Casamento {
  const linhas = planilha.map(preparar);
  const alvos = canonicas.map(preparar);
  const notas = linhas.map((l) => alvos.map((c) => 0.8 * dice(l.enunciado, c.enunciado) + 0.2 * dice(l.conjunto, c.conjunto)));
  const indiceDoAlvo = new Map(alvos.map((c, j) => [c.q.numero, j]));

  const par: Array<number | null> = linhas.map(() => null);
  const usados = new Set<number>();
  linhas.forEach((l, i) => {
    if (!(l.q.numero in escolhas)) return;
    const j = escolhas[l.q.numero] == null ? undefined : indiceDoAlvo.get(escolhas[l.q.numero] as number);
    if (j !== undefined) {
      par[i] = j;
      usados.add(j);
    }
  });

  // Os pares mais parecidos primeiro; no empate, o de mesmo número.
  const candidatos: Array<[number, number]> = [];
  linhas.forEach((l, i) => {
    if (l.q.numero in escolhas) return;
    alvos.forEach((_, j) => {
      if (notas[i][j] >= LIMIAR) candidatos.push([i, j]);
    });
  });
  candidatos.sort(
    ([i1, j1], [i2, j2]) =>
      notas[i2][j2] - notas[i1][j1] ||
      Math.abs(linhas[i1].q.numero - alvos[j1].q.numero) - Math.abs(linhas[i2].q.numero - alvos[j2].q.numero),
  );
  for (const [i, j] of candidatos) {
    if (par[i] === null && !usados.has(j)) {
      par[i] = j;
      usados.add(j);
    }
  }

  const vezes = new Map<number, number>();
  par.forEach((j) => j !== null && vezes.set(j, (vezes.get(j) ?? 0) + 1));

  const pares: Par[] = linhas.map((l, i) => {
    const manual = l.q.numero in escolhas;
    const j = par[i];
    if (j === null) {
      return {
        numeroAplicacao: l.q.numero,
        numeroCanonico: null,
        semelhanca: Math.max(0, ...notas[i]),
        situacao: 'sem_par',
        alternativaDifere: false,
        manual,
      };
    }
    const c = alvos[j];
    const difere = l.alternativas.some((texto, k) => texto !== c.alternativas[k]);
    // Texto que existe no canônico em outra letra: a ordem das alternativas foi trocada.
    const trocadas = l.alternativas.some(
      (texto, k) => texto !== '' && texto !== c.alternativas[k] && c.alternativas.includes(texto),
    );
    let situacao: Situacao = 'ok';
    if ((vezes.get(j) ?? 0) > 1) situacao = 'repetida';
    else if (l.q.correta.trim().toUpperCase() !== c.q.correta.trim().toUpperCase()) situacao = 'gabarito_diferente';
    else if (trocadas) situacao = 'alternativas_trocadas';
    return {
      numeroAplicacao: l.q.numero,
      numeroCanonico: c.q.numero,
      semelhanca: notas[i][j],
      situacao,
      alternativaDifere: difere,
      manual,
    };
  });

  const problemas: string[] = [];
  if (planilha.length !== canonicas.length) {
    problemas.push(`A planilha tem ${planilha.length} questões e o canônico tem ${canonicas.length}.`);
  }
  const numeros = new Set(planilha.map((q) => q.numero));
  if (numeros.size !== planilha.length || !planilha.every((_, i) => numeros.has(i + 1))) {
    problemas.push(`A coluna "numero" da planilha precisa ir de 1 a ${planilha.length}, sem falhas.`);
  }

  const completo = problemas.length === 0 && pares.length > 0 && pares.every((p) => p.situacao === 'ok');
  return {
    pares,
    mapa: completo
      ? pares.map((p) => ({ numero_aplicacao: p.numeroAplicacao, numero_canonico: p.numeroCanonico as number }))
      : null,
    problemas,
  };
}

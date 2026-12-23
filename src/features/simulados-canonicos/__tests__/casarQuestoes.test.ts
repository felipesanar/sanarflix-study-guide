import { describe, it, expect } from 'vitest';
import { casarQuestoes, normalizar, type QuestaoParaCasar } from '../casarQuestoes';

const q = (numero: number, enunciado: string, alternativas: string[], correta = 'A'): QuestaoParaCasar => ({
  numero,
  enunciado,
  alternativas,
  correta,
});

const CANONICAS = [
  q(1, 'Paciente de 65 anos com dispneia progressiva há três meses. Qual o exame inicial?', [
    'Radiografia de tórax',
    'Ecocardiograma',
    'Cateterismo cardíaco',
    'Ressonância magnética',
  ]),
  q(2, 'Lactente de 8 meses com febre alta e irritabilidade há um dia. Qual a conduta?', [
    'Urocultura',
    'Hemograma',
    'Alta com antitérmico',
    'Punção lombar',
  ], 'D'),
  q(3, 'Gestante de 32 semanas com pressão arterial de 160 x 110 mmHg. O que fazer?', [
    'Sulfato de magnésio',
    'Repouso domiciliar',
    'Cesárea imediata',
    'Diurético',
  ]),
];

/** A mesma prova na ordem 3, 1, 2, com as diferenças de formatação vistas na UNIATENAS. */
const PLANILHA = [
  q(1, 'Gestante de 32 semanas com pressão arterial de 160 x 110 mmHg.  O que fazer?', [
    'A) Sulfato de magnésio.',
    'B) Repouso domiciliar.',
    'C) Cesárea imediata.',
    'D) Diurético.',
  ]),
  q(2, CANONICAS[0].enunciado, CANONICAS[0].alternativas as string[]),
  q(3, CANONICAS[1].enunciado, CANONICAS[1].alternativas as string[], 'D'),
];

describe('casarQuestoes', () => {
  it('monta o mapa quando só a ordem e a formatação mudam', () => {
    const r = casarQuestoes(PLANILHA, CANONICAS);
    expect(r.problemas).toEqual([]);
    expect(r.mapa).toEqual([
      { numero_aplicacao: 1, numero_canonico: 3 },
      { numero_aplicacao: 2, numero_canonico: 1 },
      { numero_aplicacao: 3, numero_canonico: 2 },
    ]);
    expect(r.pares.every((p) => p.semelhanca === 1 && !p.alternativaDifere)).toBe(true);
  });

  it('bloqueia gabarito diferente', () => {
    const planilha = [PLANILHA[0], PLANILHA[1], { ...PLANILHA[2], correta: 'B' }];
    const r = casarQuestoes(planilha, CANONICAS);
    expect(r.pares[2].situacao).toBe('gabarito_diferente');
    expect(r.mapa).toBeNull();
  });

  it('bloqueia alternativas em posição trocada, mesmo com a mesma letra no gabarito', () => {
    const alt = CANONICAS[0].alternativas as string[];
    const planilha = [PLANILHA[0], { ...PLANILHA[1], alternativas: [alt[0], alt[2], alt[1], alt[3]] }, PLANILHA[2]];
    const r = casarQuestoes(planilha, CANONICAS);
    expect(r.pares[1].situacao).toBe('alternativas_trocadas');
    expect(r.mapa).toBeNull();
  });

  it('texto de alternativa levemente diferente avisa, mas não bloqueia', () => {
    const alt = CANONICAS[0].alternativas as string[];
    const planilha = [PLANILHA[0], { ...PLANILHA[1], alternativas: [alt[0], 'Ecocardiografia', alt[2], alt[3]] }, PLANILHA[2]];
    const r = casarQuestoes(planilha, CANONICAS);
    expect(r.pares[1]).toMatchObject({ situacao: 'ok', alternativaDifere: true });
    expect(r.mapa).not.toBeNull();
  });

  it('questão que não existe no canônico fica sem par e bloqueia', () => {
    const planilha = [PLANILHA[0], PLANILHA[1], q(3, 'Homem com dor lombar após esforço físico intenso.', ['a', 'b', 'c', 'd'])];
    const r = casarQuestoes(planilha, CANONICAS);
    expect(r.pares[2]).toMatchObject({ numeroCanonico: null, situacao: 'sem_par' });
    expect(r.mapa).toBeNull();
  });

  it('a escolha manual resolve a linha sem par', () => {
    const planilha = [PLANILHA[0], PLANILHA[1], { ...PLANILHA[2], enunciado: 'Enunciado reescrito pela IES.' }];
    expect(casarQuestoes(planilha, CANONICAS).mapa).toBeNull();
    expect(casarQuestoes(planilha, CANONICAS, { 3: 2 }).mapa).not.toBeNull();
  });

  it('a escolha manual tem prioridade sobre o casamento automático, e repetir bloqueia', () => {
    const tomada = casarQuestoes(PLANILHA, CANONICAS, { 3: 1 });
    expect(tomada.pares[1]).toMatchObject({ numeroCanonico: null, situacao: 'sem_par' });
    expect(tomada.mapa).toBeNull();

    const repetida = casarQuestoes(PLANILHA, CANONICAS, { 2: 1, 3: 1 });
    expect(repetida.pares.map((p) => p.situacao)).toEqual(['ok', 'repetida', 'repetida']);
    expect(repetida.mapa).toBeNull();
  });

  it('quantidade diferente ou numeração com falha impede o mapa', () => {
    expect(casarQuestoes(PLANILHA.slice(0, 2), CANONICAS).problemas[0]).toContain('2 questões');
    const comFalha = [PLANILHA[0], PLANILHA[1], { ...PLANILHA[2], numero: 7 }];
    expect(casarQuestoes(comFalha, CANONICAS).mapa).toBeNull();
  });

  it('normalizar não apaga o que muda o sentido', () => {
    expect(normalizar('PA ≥ 140')).not.toBe(normalizar('PA < 140'));
    expect(normalizar('1,5 mg')).not.toBe(normalizar('15 mg'));
    expect(normalizar('Rh+')).not.toBe(normalizar('Rh-'));
    expect(normalizar('1,5 mg.')).toBe(normalizar('1.5mg'));
  });
});

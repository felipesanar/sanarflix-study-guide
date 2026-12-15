import { describe, expect, it } from 'vitest';
import { montarAbaAlunos, type DadosExportRecorte } from '@/features/gestor/lib/exportarRecorte';
import type { LinhaAluno, VisaoGeral } from '@/features/gestor/api/types';

const visaoGeral = {
  evolucao: [
    { simuladoId: 's1', nome: 'Simulado A', data: '2026-03-01', valor: 50, participantes: 10 },
    { simuladoId: 's2', nome: 'Simulado B', data: '2026-05-01', valor: 55, participantes: 10 },
  ],
} as unknown as VisaoGeral;

const aluno = (nome: string, valores: (number | null)[]): LinhaAluno => ({
  id: nome,
  nome,
  semestre: 8,
  grupo: 'em_variacao',
  tendencia: 'alternando',
  proficiencias: ['s1', 's2', 's3'].map((simuladoId, i) => ({ simuladoId, valor: valores[i] })),
});

const dados = (extra: Partial<DadosExportRecorte> = {}): DadosExportRecorte => ({
  iesNome: 'IES',
  semestreRotulo: 'Geral',
  visaoGeral,
  nomesSimulados: { s3: 'Simulado C' },
  alunos: [aluno('Ana', [64.4, null, 59.3]), aluno('Bia', [null, 48.7, null])],
  ...extra,
});

describe('aba "Alunos" do XLSX — todas as notas por simulado', () => {
  it('traz uma coluna por simulado, com célula vazia onde o aluno não fez', () => {
    const { linhas } = montarAbaAlunos(dados());
    expect(linhas[3].slice(6)).toEqual(['Simulado A', 'Simulado B', 'Simulado C']);
    expect(linhas[4].slice(6)).toEqual([64.4, null, 59.3]);
    expect(linhas[5].slice(6)).toEqual([null, 48.7, null]);
    expect(linhas[2][0]).toContain('Colunas G a I');
  });

  it('coluna F repete a última nota existente do aluno', () => {
    const { linhas } = montarAbaAlunos(dados());
    expect(linhas[3][5]).toBe('Última proficiência (0–100)');
    expect(linhas[4][5]).toBe(59.3);
    expect(linhas[5][5]).toBe(48.7);
  });

  it('com simulados escolhidos no arquivo, só eles viram coluna', () => {
    const { linhas } = montarAbaAlunos(dados({ simuladosIds: ['s2'] }));
    expect(linhas[3].slice(6)).toEqual(['Simulado B']);
    expect(linhas[4].slice(6)).toEqual([null]);
    expect(linhas[5].slice(6)).toEqual([48.7]);
  });
});

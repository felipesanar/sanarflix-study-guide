import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { exportarRecorteXlsx, montarAbaAlunos, type DadosExportRecorte } from '@/features/gestor/lib/exportarRecorte';
import type { LinhaAluno, VisaoGeral } from '@/features/gestor/api/types';

vi.mock('xlsx', async (importOriginal) => ({
  ...await importOriginal<typeof XLSX>(),
  writeFile: vi.fn(),
}));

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

  const acerto = {
    simuladoId: 'out13', nome: '13/10', dataRef: '2026-10-13',
    alunos: [{ alunoId: 'Ana', acertoPct: 53.2 }],
  };

  it('inclui 13/10 e 23/10 sem TRI como acerto, em ordem cronológica mista', () => {
    const resultado = montarAbaAlunos(dados({
      datasSimulados: { s3: '2026-12-01' },
      acertoSemTri: [
        { ...acerto, simuladoId: 'out23', dataRef: '2026-10-23', alunos: [{ alunoId: 'Ana', acertoPct: 61 }] },
        acerto,
      ],
    }));
    expect(resultado.colunasSimulados.map((c) => c.id)).toEqual(['s1', 's2', 'out13', 'out23', 's3']);
    expect(resultado.colunasSimulados.filter((c) => c.acerto).map((c) => c.id)).toEqual(['out13', 'out23']);
    expect(resultado.linhas[4].slice(6)).toEqual([64.4, null, 53.2, 61, 59.3]);
  });

  it('preserva célula vazia para aluno sem respostas e zero para zero acertos', () => {
    const resultado = montarAbaAlunos(dados({ simuladosIds: ['out13'], acertoSemTri: [{ ...acerto, alunos: [{ alunoId: 'Ana', acertoPct: 0 }] }] }));
    expect(resultado.linhas[4].slice(6)).toEqual([0]);
    expect(resultado.linhas[5].slice(6)).toEqual([null]);
  });

  it('não altera as seis colunas fixas com a entrada do acerto', () => {
    const antes = montarAbaAlunos(dados());
    const depois = montarAbaAlunos(dados({ acertoSemTri: [acerto] }));
    expect(depois.linhas.slice(4).map((linha) => linha.slice(0, 6))).toEqual(antes.linhas.slice(4).map((linha) => linha.slice(0, 6)));
    expect(depois.linhas[4][4]).toBe(2);
    expect(depois.linhas[4][5]).toBe(59.3);
  });

  it('respeita os simulados selecionados também nas colunas de acerto', () => {
    const resultado = montarAbaAlunos(dados({ acertoSemTri: [acerto], simuladosIds: ['s2'] }));
    expect(resultado.colunasSimulados.map((c) => c.id)).toEqual(['s2']);
  });

  it('dá prioridade à proficiência quando ela já estiver disponível', () => {
    const resultado = montarAbaAlunos(dados({ acertoSemTri: [{ ...acerto, simuladoId: 's1' }], simuladosIds: ['s1'] }));
    expect(resultado.colunasSimulados[0].acerto).toBe(false);
    expect(resultado.linhas[4].slice(6)).toEqual([64.4]);
  });

  it('gera um XLSX que preserva o valor numérico e o exibe como percentual de acerto', () => {
    exportarRecorteXlsx(dados({ acertoSemTri: [acerto], simuladosIds: ['out13'] }), ['alunos']);
    const livro = vi.mocked(XLSX.writeFile).mock.lastCall?.[0];
    expect(livro?.Sheets.Alunos.G5.v).toBe(53.2);
    expect(XLSX.utils.format_cell(livro?.Sheets.Alunos.G5)).toBe('53.2%');
    expect(livro?.Sheets.Alunos.F5.v).toBe(59.3);
  });
});

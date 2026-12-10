import { describe, expect, it } from 'vitest';
import { nomeArquivoExportacao } from '@/features/gestor/lib/exportarEngajamento';
import { montarPdfEngajamento } from '@/features/gestor/lib/exportarEngajamentoPdf';
import { secaoCsv } from '@/features/gestor/lib/exportarCsv';

describe('Exportar Engajamento em PDF', () => {
  it('nome do arquivo PDF termina em .pdf', () => {
    expect(nomeArquivoExportacao('questoes', 'UVA', new Date(2026, 11, 10), 'pdf')).toBe('gestor-engajamento-questoes-uva-2026-12-10.pdf');
  });
  it('gera PDF com as seções', () => {
    type L = { Indicador: string; Valor: number };
    const s = secaoCsv<L>({ titulo: 'Indicadores · Período: x', colunas: [
      { cabecalho: 'Indicador', valor: (l) => l.Indicador }, { cabecalho: 'Valor', valor: (l) => l.Valor }],
      linhas: Array.from({ length: 80 }, (_, i) => ({ Indicador: `Item ${i}`, Valor: i })) });
    const doc = montarPdfEngajamento([s], { aba: 'visao-geral', iesNome: 'UVA', agora: new Date(2026, 11, 10) });
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });
});

/**
 * PDF do "Exportar" do Engajamento: mesmas seções do CSV (`exportarEngajamento.ts`),
 * desenhadas com a identidade SanarFlix Academy (faixa vinho + logo, tabelas com
 * cabeçalho vinho e zebra rosada, rodapé com paginação). Só desenho, nenhum cálculo.
 */
import jsPDF from 'jspdf';
import type { SecaoCsv } from '@/features/gestor/lib/exportarCsv';
import type { AbaExportavel } from '@/features/gestor/lib/exportarEngajamento';

type RGB = [number, number, number];
const WINE: RGB = [147, 31, 31];
const WINE_DARK: RGB = [105, 22, 22];
const ZEBRA: RGB = [253, 247, 247];
const BORDA: RGB = [240, 220, 220];
const TEXTO: RGB = [17, 18, 18];
const SUAVE: RGB = [110, 110, 110];

export const ROTULO_ABA: Record<AbaExportavel, string> = {
  'visao-geral': 'Visão geral',
  questoes: 'Questões',
  conteudos: 'Conteúdos',
};

const limpar = (s: string) => (s ?? '').replace(/[\u0000-\u001F]/g, '').replace(/[^\u0000-\u00FF·—–]/g, '').trim();

async function carregarLogo(): Promise<string | null> {
  try {
    const res = await fetch('/sanarflix-academy-lockup-red.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onloadend = () => resolve(r.result as string);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** "Indicadores · Período: …" → ["Indicadores", "Período: …"]. */
function separarTitulo(titulo: string): [string, string] {
  const i = titulo.indexOf(' · ');
  return i < 0 ? [titulo, ''] : [titulo.slice(0, i), titulo.slice(i + 3)];
}

const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));

export interface OpcoesPdfEngajamento {
  aba: AbaExportavel;
  iesNome: string;
  logo?: string | null;
  agora?: Date;
}

export function montarPdfEngajamento(secoes: ReadonlyArray<SecaoCsv<unknown>>, o: OpcoesPdfEngajamento): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const UTIL = W - 2 * M;
  const LIMITE = H - 18;
  const agora = o.agora ?? new Date();
  const dataTxt = agora.toLocaleDateString('pt-BR');
  const validas = secoes.filter((s) => s.colunas.length > 0);
  const recorte = validas.length ? separarTitulo(validas[0].titulo)[1] : '';

  // Faixa de marca
  const HB = 30;
  doc.setFillColor(...WINE_DARK); doc.rect(0, 0, W, HB, 'F');
  doc.setFillColor(...WINE); doc.rect(0, 0, W * 0.55, HB, 'F');
  doc.triangle(W * 0.55, 0, W * 0.55 + 16, 0, W * 0.55, HB, 'F');
  if (o.logo) {
    doc.setFillColor(255, 255, 255); doc.roundedRect(M - 3, 6, 62, 18, 3, 3, 'F');
    try { doc.addImage(o.logo, 'PNG', M, 8, 54, 14); } catch { /* sem logo */ }
  } else {
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
    doc.text('SanarFlix Academy', M, 18);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
  doc.text(limpar(`Relatório de Engajamento – ${ROTULO_ABA[o.aba]}`), W - M, 11, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
  doc.text(limpar(o.iesNome), W - M, 17, { align: 'right' });
  doc.text(`Exportado em ${dataTxt}`, W - M, 22, { align: 'right' });

  let y = HB + 7;
  if (recorte) {
    doc.setTextColor(...SUAVE); doc.setFontSize(8);
    const linhas = doc.splitTextToSize(limpar(recorte), UTIL);
    doc.text(linhas, M, y);
    y += linhas.length * 4 + 3;
  }

  const novaPagina = () => { doc.addPage(); y = M + 4; };

  for (const s of validas) {
    const [nome] = separarTitulo(s.titulo);
    const cab = s.colunas.map((c) => limpar(c.cabecalho));
    const linhas = s.linhas.map((l) => s.colunas.map((c) => limpar(fmt(c.valor(l)))));

    // Larguras proporcionais ao maior texto da coluna (com piso e teto)
    const pesos = cab.map((h, i) => Math.min(40, Math.max(6, h.length, ...linhas.map((r) => r[i].length))));
    const soma = pesos.reduce((a, b) => a + b, 0);
    const larg = pesos.map((p) => (p / soma) * UTIL);
    doc.setFontSize(8);

    const altura = (cels: string[]) =>
      Math.max(...cels.map((c, i) => doc.splitTextToSize(c, larg[i] - 3).length)) * 3.6 + 2.6;

    const desenharCab = () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
      const h = altura(cab);
      doc.setFillColor(...WINE); doc.rect(M, y, UTIL, h, 'F');
      doc.setTextColor(255, 255, 255);
      let x = M;
      cab.forEach((c, i) => {
        const dir = i > 0;
        doc.text(doc.splitTextToSize(c, larg[i] - 3), dir ? x + larg[i] - 1.5 : x + 1.5, y + 4, { align: dir ? 'right' : 'left' });
        x += larg[i];
      });
      y += h;
    };

    if (y + 22 > LIMITE) novaPagina();
    // Título da seção com régua
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...WINE_DARK);
    doc.text(limpar(nome), M, y + 4);
    doc.setDrawColor(...WINE); doc.setLineWidth(0.5); doc.line(M, y + 6, M + 18, y + 6);
    y += 9;
    desenharCab();

    linhas.forEach((r, ri) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
      const h = altura(r);
      if (y + h > LIMITE) { novaPagina(); desenharCab(); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); }
      if (ri % 2 === 1) { doc.setFillColor(...ZEBRA); doc.rect(M, y, UTIL, h, 'F'); }
      doc.setDrawColor(...BORDA); doc.setLineWidth(0.15); doc.line(M, y + h, M + UTIL, y + h);
      let x = M;
      r.forEach((c, i) => {
        const dir = i > 0;
        doc.setTextColor(...(i === 0 ? TEXTO : WINE_DARK));
        doc.setFont('helvetica', i === 0 ? 'normal' : 'bold');
        doc.text(doc.splitTextToSize(c, larg[i] - 3), dir ? x + larg[i] - 1.5 : x + 1.5, y + 4.2, { align: dir ? 'right' : 'left' });
        x += larg[i];
      });
      y += h;
    });
    if (linhas.length === 0) {
      doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(...SUAVE);
      doc.text('Sem dados no recorte.', M + 1.5, y + 4.5);
      y += 7;
    }
    y += 7;
  }

  // Rodapé
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...WINE); doc.setLineWidth(0.4); doc.line(M, H - 12, W - M, H - 12);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...WINE_DARK);
    doc.text('SanarFlix Academy', M, H - 7.5);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...SUAVE);
    doc.text(`Gerado em ${dataTxt}`, W / 2, H - 7.5, { align: 'center' });
    doc.text(`Página ${p} de ${total}`, W - M, H - 7.5, { align: 'right' });
  }
  return doc;
}

export async function baixarPdfEngajamento(
  nomeArquivo: string,
  secoes: ReadonlyArray<SecaoCsv<unknown>>,
  o: Omit<OpcoesPdfEngajamento, 'logo'>,
) {
  const logo = await carregarLogo();
  montarPdfEngajamento(secoes, { ...o, logo }).save(nomeArquivo);
}

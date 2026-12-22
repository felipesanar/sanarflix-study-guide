/**
 * Leitura da planilha de questões (.xlsx) e envio das imagens embutidas. Usado pelo simulado
 * avulso, pelo cadastro do canônico e pela ordem própria do especial.
 */
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Logger } from '@/utils/logger';
import {
  extractImagesFromXlsx,
  compressBase64Image,
  buildImageColCandidates,
  type ExtractedImagesResult,
} from '@/utils/xlsxImageExtractor';

export type ImageSlot = 'enunciado' | 'enunciado2' | 'comentario';
export type ImageUploadInput = { ordem: number; slot: ImageSlot; data: string; mime: string };
export type ImageUploadResult = {
  urlsByOrdem: Record<number, { enunciado?: string; enunciado2?: string; comentario?: string }>;
  partialErrors: Array<{ ordem: number; slot?: string; message: string }>;
  fatalError: string | null;
};

export interface EmbeddedImage {
  base64: string;
  mimeType: string;
}

export interface Questao {
  ordem: number;
  numero_questao?: number;
  grande_area?: string;
  especialidade?: string;
  tema?: string;
  competencia?: string;
  enunciado: string;
  alternativa_a: string;
  alternativa_b: string;
  alternativa_c: string;
  alternativa_d: string;
  alternativa_e: string | null;
  correta: 'A' | 'B' | 'C' | 'D' | 'E';
  comentario: string | null;
  feedback_corretas: string | null;
  imagem: string | null;
  imagem_2?: string | null;
  imagem_comentario?: string | null;
  observacao: string | null;
  _embeddedEnunciado?: EmbeddedImage;
  _embeddedEnunciado2?: EmbeddedImage;
  _embeddedComentario?: EmbeddedImage;
}

export interface ParsedFile {
  questoes: Questao[];
  imageStats: ExtractedImagesResult['stats'];
  imageColCandidates: { enunciado: number[]; comentario: number[] };
}

export function baixarModeloPlanilha() {
  const templateData = [
    {
      numero: 1,
      'Grande Área': 'Clínica Médica',
      Especialidade: 'Cardiologia',
      Tema: 'Insuficiência Cardíaca',
      Enunciado: 'Paciente de 65 anos apresenta dispneia progressiva há 3 meses. Qual o exame inicial mais indicado?',
      'Imagem do Enunciado': '',
      'Imagem 2 do Enunciado': '',
      'Alternativa A': 'Radiografia de tórax',
      'Alternativa B': 'Ecocardiograma',
      'Alternativa C': 'Cateterismo cardíaco',
      'Alternativa D': 'Ressonância magnética cardíaca',
      'Alternativa E': 'Tomografia de tórax',
      Gabarito: 'A',
      Comentário: 'A radiografia de tórax é o exame inicial de escolha para avaliar dispneia.',
      'Imagem do Comentário': '',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(templateData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Simulado');
  XLSX.writeFile(workbook, 'modelo_simulado.xlsx');
  toast.success('Modelo baixado', {
    description: 'Cole imagens diretamente nas colunas "Imagem do Enunciado" e "Imagem do Comentário".',
  });
}

/** Lança com mensagem pronta para o admin quando a planilha não serve. */
export async function lerPlanilhaQuestoes(
  file: File,
  aoAvancar: (porcentagem: number) => void = () => {},
): Promise<ParsedFile> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const jsonData = XLSX.utils.sheet_to_json(worksheet) as Record<string, unknown>[];
  aoAvancar(30);

  const requiredColumns = [
    'numero',
    'grande área',
    'especialidade',
    'tema',
    'enunciado',
    'alternativa a',
    'alternativa b',
    'alternativa c',
    'alternativa d',
    'gabarito',
    'comentário',
  ];
  const firstRow = jsonData[0] ?? {};
  const originalKeys = Object.keys(firstRow);
  const norm = (k: string) => {
    const lower = k.toLowerCase().trim();
    return lower === 'número' ? 'numero' : lower;
  };
  const columns = originalKeys.map(norm);
  const missingColumns = requiredColumns.filter((col) => !columns.includes(col));
  if (missingColumns.length > 0) {
    throw new Error(
      `O arquivo está incompleto. Colunas obrigatórias faltando:\n${missingColumns.join(', ')}\n\nColunas esperadas:\n${requiredColumns.join(', ')}`,
    );
  }

  const { enunciadoColCandidates, enunciado2ColCandidates, comentarioColCandidates, numeroColIndex } =
    buildImageColCandidates(originalKeys);

  if (numeroColIndex < 0) {
    throw new Error(
      'Coluna obrigatória "numero" não encontrada.\n\nAdicione uma coluna chamada exatamente "numero" com o número sequencial de cada questão (1, 2, 3...).\n\nSem essa coluna não é possível vincular as imagens embutidas às questões corretas.',
    );
  }

  const numeroErrors: string[] = [];
  const numerosVistos = new Map<number, number>();
  jsonData.forEach((row, idx) => {
    const linhaPlanilha = idx + 2;
    const normalized: Record<string, unknown> = {};
    Object.keys(row).forEach((k) => {
      normalized[k.toLowerCase().trim()] = row[k];
    });
    const raw = normalized['numero'];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      numeroErrors.push(`Linha ${linhaPlanilha}: coluna "numero" está vazia`);
      return;
    }
    const num = Number(String(raw).trim());
    if (!Number.isInteger(num) || num <= 0) {
      numeroErrors.push(`Linha ${linhaPlanilha}: "numero" deve ser um inteiro positivo (encontrado: "${raw}")`);
      return;
    }
    if (numerosVistos.has(num)) {
      numeroErrors.push(`Linha ${linhaPlanilha}: número ${num} duplicado (já usado na linha ${numerosVistos.get(num)})`);
      return;
    }
    numerosVistos.set(num, linhaPlanilha);
  });
  if (numeroErrors.length > 0) {
    const preview = numeroErrors.slice(0, 10).join('\n');
    const extra = numeroErrors.length > 10 ? `\n\n…e mais ${numeroErrors.length - 10} erro(s).` : '';
    throw new Error(`Problemas na coluna "numero":\n\n${preview}${extra}`);
  }

  aoAvancar(50);

  let extracted: ExtractedImagesResult = {
    enunciadoImages: {},
    enunciado2Images: {},
    comentarioImages: {},
    stats: {
      totalMedia: 0,
      matchedEnunciado: 0,
      matchedEnunciado2: 0,
      matchedComentario: 0,
      skippedNoAnchor: 0,
      skippedWrongColumn: 0,
      skippedNoQuestionNumber: 0,
    },
    debug: { anchors: [] },
  };
  if (enunciadoColCandidates.length > 0 || enunciado2ColCandidates.length > 0 || comentarioColCandidates.length > 0) {
    try {
      extracted = await extractImagesFromXlsx(arrayBuffer, {
        enunciadoColCandidates,
        enunciado2ColCandidates,
        comentarioColCandidates,
        numeroColIndex,
      });
    } catch (extractErr) {
      Logger.warn('[planilhaQuestoes] falha ao extrair imagens embutidas:', extractErr);
    }
  }

  aoAvancar(70);

  const questoes: Questao[] = await Promise.all(
    jsonData.map(async (row, index) => {
      const normalizedRow: Record<string, unknown> = {};
      Object.keys(row).forEach((key) => {
        normalizedRow[key.toLowerCase().trim()] = row[key];
      });

      const correta = String(normalizedRow['gabarito'] ?? '').toUpperCase();
      if (!correta || !['A', 'B', 'C', 'D', 'E'].includes(correta)) {
        throw new Error(`Questão ${index + 1}: campo "Gabarito" inválido. Deve ser A, B, C, D ou E. Valor: "${correta}"`);
      }
      if (correta === 'E' && !String(normalizedRow['alternativa e'] ?? '').trim()) {
        throw new Error(`Questão ${index + 1}: gabarito é "E", mas a coluna "Alternativa E" está vazia.`);
      }

      const numeroQuestao = Number(normalizedRow['numero']) || index + 1;
      const rawEnunciado = extracted.enunciadoImages[numeroQuestao];
      const rawEnunciado2 = extracted.enunciado2Images[numeroQuestao];
      const rawComentario = extracted.comentarioImages[numeroQuestao];

      const [embeddedEnunciado, embeddedEnunciado2, embeddedComentario] = await Promise.all([
        rawEnunciado ? compressBase64Image(rawEnunciado.base64, rawEnunciado.mimeType) : Promise.resolve(undefined),
        rawEnunciado2 ? compressBase64Image(rawEnunciado2.base64, rawEnunciado2.mimeType) : Promise.resolve(undefined),
        rawComentario ? compressBase64Image(rawComentario.base64, rawComentario.mimeType) : Promise.resolve(undefined),
      ]);

      return {
        ordem: index + 1,
        numero_questao: Number(normalizedRow['numero']) || index + 1,
        grande_area: String(normalizedRow['grande área'] ?? ''),
        especialidade: String(normalizedRow['especialidade'] ?? ''),
        tema: String(normalizedRow['tema'] ?? ''),
        competencia: '',
        enunciado: String(normalizedRow['enunciado'] ?? ''),
        alternativa_a: String(normalizedRow['alternativa a'] ?? ''),
        alternativa_b: String(normalizedRow['alternativa b'] ?? ''),
        alternativa_c: String(normalizedRow['alternativa c'] ?? ''),
        alternativa_d: String(normalizedRow['alternativa d'] ?? ''),
        alternativa_e: String(normalizedRow['alternativa e'] ?? '').trim() || null,
        correta: correta as 'A' | 'B' | 'C' | 'D' | 'E',
        comentario: normalizedRow['comentário'] ? String(normalizedRow['comentário']) : null,
        feedback_corretas: null,
        imagem: null,
        imagem_2: null,
        imagem_comentario: null,
        observacao: null,
        _embeddedEnunciado: embeddedEnunciado,
        _embeddedEnunciado2: embeddedEnunciado2,
        _embeddedComentario: embeddedComentario,
      };
    }),
  );

  aoAvancar(100);
  return {
    questoes,
    imageStats: extracted.stats,
    imageColCandidates: { enunciado: enunciadoColCandidates, comentario: comentarioColCandidates },
  };
}

export const totalImagensVinculadas = (stats: ParsedFile['imageStats']) =>
  stats.matchedEnunciado + stats.matchedEnunciado2 + stats.matchedComentario;

/** `chave` define o número usado no nome do arquivo (ordem na aplicação ou número canônico). */
export function imagensParaEnvio(questoes: Questao[], chave: (q: Questao) => number): ImageUploadInput[] {
  const payload: ImageUploadInput[] = [];
  for (const q of questoes) {
    const slots: Array<[ImageSlot, EmbeddedImage | undefined]> = [
      ['enunciado', q._embeddedEnunciado],
      ['enunciado2', q._embeddedEnunciado2],
      ['comentario', q._embeddedComentario],
    ];
    for (const [slot, imagem] of slots) {
      if (imagem) payload.push({ ordem: chave(q), slot, data: imagem.base64, mime: imagem.mimeType });
    }
  }
  return payload;
}

/** Sobe imagens de simulado via edge function `admin-upload-simulado-images` (best-effort). */
export async function uploadSimuladoImages(
  dono: { simulado_id: string } | { canonico_id: string },
  images: ImageUploadInput[],
): Promise<ImageUploadResult> {
  const urlsByOrdem: ImageUploadResult['urlsByOrdem'] = {};
  if (images.length === 0) return { urlsByOrdem, partialErrors: [], fatalError: null };

  const { data, error } = await supabase.functions.invoke('admin-upload-simulado-images', {
    body: { ...dono, images },
  });

  if (error) {
    let detalhe = error.message ?? String(error);
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.text === 'function') {
      const status = ctx.status;
      const body = await ctx.text().catch(() => '');
      detalhe = `HTTP ${status} — ${body || error.message}`;
    }
    Logger.error('[planilhaQuestoes] admin-upload-simulado-images falhou:', detalhe);
    return { urlsByOrdem, partialErrors: [], fatalError: detalhe };
  }

  const returnedUrls = (data?.urls ?? []) as Array<{ ordem: number; slot: ImageSlot; url: string }>;
  for (const u of returnedUrls) {
    if (!urlsByOrdem[u.ordem]) urlsByOrdem[u.ordem] = {};
    urlsByOrdem[u.ordem][u.slot] = u.url;
  }
  const partialErrors = (data?.errors ?? []) as ImageUploadResult['partialErrors'];
  return { urlsByOrdem, partialErrors, fatalError: null };
}

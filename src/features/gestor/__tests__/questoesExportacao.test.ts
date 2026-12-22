import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import { buscarQuestoesExportacao } from '@/features/gestor/api/queries';

const META = { periodo: '01/12/2026', fonte: 'x', atualizadoEm: 'x', criterio: 'x', partial: false, lowSample: false };
const questao = (numero: number) => ({ numero, grandeArea: 'Clínica Médica', acertoPct: 50 });

/** Imita o servidor: no máximo 100 por página, como o clamp de `get_gestor_questoes`. */
function servidorCom(total: number, entregues = total) {
  mockRpc.mockImplementation((_fn?: string, args?: { p_page: number; p_page_size: number }) => {
    if (!args) return Promise.resolve({ data: null, error: null });
    const tamanho = Math.min(args.p_page_size, 100);
    const inicio = (args.p_page - 1) * tamanho;
    const data = Array.from({ length: Math.max(0, Math.min(tamanho, entregues - inicio)) }, (_, i) => questao(inicio + i + 1));
    return Promise.resolve({
      data: { data: { data, page: args.p_page, pageSize: tamanho, total, totalPages: Math.ceil(total / tamanho) }, meta: META },
      error: null,
    });
  });
}

describe('exportação de "Questão por questão"', () => {
  beforeEach(() => mockRpc.mockReset());

  it('envia p_area explícito (null) em toda chamada — sem ele a RPC não é encontrada', async () => {
    servidorCom(100);
    await buscarQuestoesExportacao('ies-1', 'geral', 'sim-1');
    expect(mockRpc).toHaveBeenCalledTimes(1);
    const [fn, args] = mockRpc.mock.calls[0];
    expect(fn).toBe('get_gestor_questoes');
    expect(args).toHaveProperty('p_area', null);
    expect(args).toMatchObject({ p_ies_id: 'ies-1', p_semestre: 'geral', p_simulado_id: 'sim-1', p_sort: 'numero' });
  });

  it('simulado com 143 questões sai completo, em ordem, buscando as duas páginas', async () => {
    servidorCom(143);
    const { data } = await buscarQuestoesExportacao('ies-1', 'geral', 'sim-1');
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(data.data).toHaveLength(143);
    expect(data.data.map((q) => q.numero)).toEqual(Array.from({ length: 143 }, (_, i) => i + 1));
    expect(data.total).toBe(143);
  });

  it('falha em vez de entregar arquivo parcial quando faltam questões', async () => {
    servidorCom(143, 120);
    await expect(buscarQuestoesExportacao('ies-1', 'geral', 'sim-1')).rejects.toThrow(/incompleta \(120 de 143\)/);
  });
});

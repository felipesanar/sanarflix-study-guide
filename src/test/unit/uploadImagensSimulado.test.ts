import { describe, it, expect } from 'vitest';
import { alvoDoCorpo, caminhoImagem } from '../../../supabase/functions/admin-upload-simulado-images/caminho';

const ID = '11111111-2222-3333-4444-555555555555';

describe('admin-upload-simulado-images/caminho', () => {
  it('modo simulado grava no mesmo caminho de antes', () => {
    expect(caminhoImagem({ tipo: 'simulado', id: ID }, 7, 'enunciado', 'image/png')).toBe(`${ID}/7_enunciado.png`);
    expect(caminhoImagem({ tipo: 'simulado', id: ID }, 12, 'comentario', 'image/jpeg')).toBe(`${ID}/12_comentario.jpg`);
  });

  it('modo canônico grava em canonicos/{id}/', () => {
    expect(caminhoImagem({ tipo: 'canonico', id: ID }, 7, 'enunciado2', 'image/webp')).toBe(
      `canonicos/${ID}/7_enunciado2.webp`,
    );
  });

  it('mime desconhecido vira png', () => {
    expect(caminhoImagem({ tipo: 'canonico', id: ID }, 1, 'enunciado', 'image/x-emf')).toBe(
      `canonicos/${ID}/1_enunciado.png`,
    );
  });

  it('o corpo precisa de exatamente um dono', () => {
    expect(alvoDoCorpo({ simulado_id: ID })).toEqual({ tipo: 'simulado', id: ID });
    expect(alvoDoCorpo({ canonico_id: ID })).toEqual({ tipo: 'canonico', id: ID });
    expect(alvoDoCorpo({})).toBeNull();
    expect(alvoDoCorpo({ simulado_id: ID, canonico_id: ID })).toBeNull();
  });
});

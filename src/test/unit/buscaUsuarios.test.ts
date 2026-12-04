import { describe, it, expect } from 'vitest';
import { buildBuscaUsuariosOr } from '@/components/admin/usuarios/buscaUsuarios';

/**
 * Busca da lista de Usuários: antes removia `_`, `%`, `,` e `()` do termo, então
 * e-mail com underscore não era encontrado (Fase 7 de "inativar, não excluir").
 */
describe('buildBuscaUsuariosOr', () => {
  it('termo vazio não filtra', () => {
    expect(buildBuscaUsuariosOr('   ')).toBeNull();
  });

  it('mantém o underscore, escapado como literal do LIKE', () => {
    expect(buildBuscaUsuariosOr('abel_freitag')).toBe(
      'nome.ilike."%abel\\\\_freitag%",email.ilike."%abel\\\\_freitag%"',
    );
  });

  it('% também é literal; vírgula e parênteses ficam dentro das aspas', () => {
    expect(buildBuscaUsuariosOr('50%, (x)')).toBe(
      'nome.ilike."%50\\\\%, (x)%",email.ilike."%50\\\\%, (x)%"',
    );
  });

  it('aspas e barra invertida são escapadas para o valor entre aspas', () => {
    expect(buildBuscaUsuariosOr('a"b')).toBe('nome.ilike."%a\\"b%",email.ilike."%a\\"b%"');
  });

  it('nome comum passa igual, só com espaços das pontas removidos', () => {
    expect(buildBuscaUsuariosOr('  Maria Silva ')).toBe('nome.ilike."%Maria Silva%",email.ilike."%Maria Silva%"');
  });
});

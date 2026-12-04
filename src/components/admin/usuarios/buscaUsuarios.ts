/**
 * Filtro `.or()` do PostgREST para a busca da lista de Usuários (nome ou e-mail).
 *
 * Antes a busca REMOVIA `%`, `_`, `,` e `()` do texto, então um e-mail como
 * `abel_freitag@...` nunca era encontrado. Agora o termo vai entre aspas duplas
 * (vírgula e parênteses deixam de ser delimitadores do `.or()`), `%` e `_` são
 * escapados para o LIKE (`\%`, `\_` = caractere literal) e `\`/`"` são escapados
 * para o valor entre aspas do PostgREST.
 *
 * Retorna `null` para termo vazio (sem filtro).
 */
export function buildBuscaUsuariosOr(termo: string): string | null {
  const t = termo.trim();
  if (!t) return null;
  const like = t.replace(/[\\%_]/g, (c) => `\\${c}`);
  const quoted = `"%${like.replace(/["\\]/g, (c) => `\\${c}`)}%"`;
  return `nome.ilike.${quoted},email.ilike.${quoted}`;
}

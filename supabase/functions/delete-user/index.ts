import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { maskEmail } from "../_shared/auth.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";

/**
 * delete-user — desde a Fase 7 da iniciativa "inativar, não excluir" esta função
 * NÃO apaga mais ninguém: todos os modos INATIVAM (status 'inativo', login
 * bloqueado, sessões encerradas) via RPC `admin_inativar_usuarios`, preservando
 * notas, respostas e consumo. O nome foi mantido para não quebrar clientes
 * antigos (bundles em cache chamam `delete-user`). A exclusão real virou
 * anonimização (`admin_anonimizar_usuario`), feita fora daqui.
 *
 * Modos (iguais aos de antes):
 *  1. { ies_id, resolve_only: true, semestre?, cursor?, page_size? } → ids ATIVOS
 *     da IES (paginado), sem o próprio admin e sem admins.
 *  2. { user_ids: string[], motivo? } → inativa em lote (até MAX_BATCH_SIZE).
 *  3. { user_id, motivo? } → inativa um usuário.
 */
const FN_NAME = 'delete-user';

// A RPC aceita até 2000; o cliente pagina em lotes deste tamanho.
const MAX_BATCH_SIZE = 500;

type Ignorado = { id: string; motivo: string };

async function fetchIesUserIdsPage(
  supabaseAdmin: ReturnType<typeof createClient>,
  iesId: string,
  cursor: number,
  pageSize: number,
  semestre?: number,
): Promise<{ ids: string[]; hasMore: boolean }> {
  let query = supabaseAdmin
    .from('users')
    .select('id')
    .eq('id_ies', iesId)
    .eq('status', 'ativo')
    .order('id');

  if (semestre !== undefined && semestre !== null && !Number.isNaN(semestre)) {
    query = query.eq('semestre', semestre);
  }

  const { data, error } = await query.range(cursor, cursor + pageSize - 1);

  if (error) throw error;
  const ids = (data || []).map(u => u.id);
  return { ids, hasMore: ids.length === pageSize };
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  const corsHeaders = buildCorsHeaders(origin);

  if (req.method === 'OPTIONS') {
    if (!corsHeaders) {
      return new Response(JSON.stringify({ error: 'forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(null, { headers: corsHeaders });
  }

  if (!corsHeaders) {
    return new Response(JSON.stringify({ error: 'forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  try {
    const rl = await checkRateLimit(req, { key: FN_NAME, limitPerMin: 20 });
    if (!rl.allowed) return json({ error: 'rate_limited' }, 429);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Não autorizado' }, 401);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const token = authHeader.replace('Bearer ', '');
    const { data: { user: caller }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !caller) return json({ error: 'Não autorizado' }, 401);

    const { data: roles } = await supabaseAdmin.rpc('get_user_roles', { _user_id: caller.id });
    if (!roles?.includes('admin')) return json({ error: 'Permissão negada' }, 403);

    const body = await req.json();
    const { user_id, user_ids, ies_id } = body;
    const motivo: string | null = typeof body.motivo === 'string' && body.motivo.trim() ? body.motivo.trim() : null;

    // ──── Modo 1: ids ATIVOS da IES (paginado) ────
    if (ies_id && body.resolve_only) {
      const cursor = body.cursor ?? 0;
      const pageSize = Math.min(body.page_size ?? 500, 500);
      const semestre = body.semestre !== undefined && body.semestre !== null ? parseInt(body.semestre) : undefined;

      const { ids: rawIds, hasMore } = await fetchIesUserIdsPage(supabaseAdmin, ies_id, cursor, pageSize, semestre);
      const filteredIds = rawIds.filter(id => id !== caller.id);

      let ids = filteredIds;
      if (filteredIds.length > 0) {
        const { data: adminRoles } = await supabaseAdmin
          .from('user_roles').select('user_id').eq('role', 'admin').in('user_id', filteredIds);
        const adminIds = new Set((adminRoles || []).map(r => r.user_id));
        ids = filteredIds.filter(id => !adminIds.has(id));
      }

      return json({ success: true, user_ids: ids, has_more: hasMore, next_cursor: hasMore ? cursor + pageSize : null });
    }

    // ──── Modos 2 e 3: inativar ────
    const alvo: string[] = Array.isArray(user_ids) && user_ids.length > 0
      ? user_ids.slice(0, MAX_BATCH_SIZE)
      : user_id ? [user_id] : [];
    if (alvo.length === 0) return json({ error: 'user_id, user_ids ou ies_id é obrigatório' }, 400);

    // A RPC usa auth.uid() (checa admin, recusa a si mesmo e admins, grava a
    // auditoria em nome de quem chamou), então é chamada com o JWT do admin.
    const supabaseCaller = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: authHeader } },
    });
    const { data: rpc, error: rpcError } = await supabaseCaller.rpc('admin_inativar_usuarios', {
      p_user_ids: alvo,
      p_motivo: motivo,
    });
    if (rpcError) {
      console.error(`[delete-user] admin_inativar_usuarios: ${rpcError.message}`);
      return json({ success: false, error: 'Falha ao inativar usuários' }, 500);
    }

    const inativados: string[] = rpc?.inativados ?? [];
    const ignorados: Ignorado[] = rpc?.ignorados ?? [];

    const { data: detalhes } = await supabaseAdmin.from('users').select('id, nome, email').in('id', alvo);
    const info = new Map((detalhes || []).map(u => [u.id, { nome: u.nome, email: u.email }]));
    const failed = ignorados.map(ig => ({
      id: ig.id,
      nome: info.get(ig.id)?.nome || '',
      email: info.get(ig.id)?.email || '',
      error: ig.motivo,
    }));

    console.log(`[delete-user] Admin ${maskEmail(caller.email)}: ${inativados.length} inativado(s), ${failed.length} ignorado(s)`);

    // Modo 3 mantém o formato de resposta simples de antes.
    if (!Array.isArray(user_ids)) {
      if (inativados.length === 1) return json({ success: true, inativado: true });
      return json({ success: false, error: failed[0]?.error || 'Não foi possível inativar' }, 409);
    }

    // `deleted` fica como alias de `inativados` para bundles antigos.
    return json({ success: true, results: { inativados, deleted: inativados, failed } });
  } catch (error) {
    console.error('[delete-user] Unexpected error:', error);
    return json({ error: 'Erro interno do servidor' }, 500);
  }
});

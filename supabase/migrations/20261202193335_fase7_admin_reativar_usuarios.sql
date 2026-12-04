-- Iniciativa "inativar, não excluir" — Fase 7: reativar usuário inativo.
-- Par de admin_inativar_usuarios (Fase 2). Só admin; volta status para 'ativo',
-- limpa inativado_em/motivo e libera o login (banned_until = NULL).
-- Não reativa: anonimizado (irreversível) e quem tem o acesso temporário já
-- expirado (o login continuaria bloqueado; ajuste a validade antes).

CREATE OR REPLACE FUNCTION public.admin_reativar_usuarios(p_user_ids uuid[], p_motivo text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_caller     uuid := auth.uid();
  v_motivo     text := nullif(btrim(p_motivo), '');
  v_reativados uuid[] := ARRAY[]::uuid[];
  v_ignorados  jsonb := '[]'::jsonb;
  v_id         uuid;
  v_status     text;
BEGIN
  IF v_caller IS NULL OR NOT public.has_role(v_caller, 'admin') THEN
    RAISE EXCEPTION 'Permissão negada: apenas administradores podem reativar usuários' USING ERRCODE = '42501';
  END IF;
  IF p_user_ids IS NULL OR coalesce(array_length(p_user_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos um usuário' USING ERRCODE = '22023';
  END IF;
  IF array_length(p_user_ids, 1) > 2000 THEN
    RAISE EXCEPTION 'Máximo de 2000 usuários por chamada' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.permitir_alteracao_status_usuario', 'on', true);

  FOR v_id IN SELECT DISTINCT x FROM unnest(p_user_ids) AS x LOOP
    SELECT u.status INTO v_status FROM public.users u WHERE u.id = v_id FOR UPDATE;

    IF NOT FOUND THEN
      v_ignorados := v_ignorados || jsonb_build_object('id', v_id, 'motivo', 'usuário não encontrado');
    ELSIF v_status = 'ativo' THEN
      v_ignorados := v_ignorados || jsonb_build_object('id', v_id, 'motivo', 'já está ativo');
    ELSIF v_status = 'anonimizado' THEN
      v_ignorados := v_ignorados || jsonb_build_object('id', v_id, 'motivo', 'anonimizado não pode ser reativado');
    ELSIF EXISTS (SELECT 1 FROM public.user_access_expirations e
                   WHERE e.user_id = v_id AND e.expirado_em IS NOT NULL) THEN
      v_ignorados := v_ignorados || jsonb_build_object('id', v_id, 'motivo', 'acesso temporário expirado: ajuste a validade antes de reativar');
    ELSE
      UPDATE public.users
         SET status = 'ativo', inativado_em = NULL, inativado_motivo = NULL
       WHERE id = v_id;

      UPDATE auth.users SET banned_until = NULL WHERE id = v_id;

      INSERT INTO public.admin_audit_log (admin_id, action, target_user_id, metadata)
      VALUES (v_caller, 'reactivate_user', v_id, jsonb_build_object('motivo', v_motivo));

      v_reativados := v_reativados || v_id;
    END IF;
  END LOOP;

  PERFORM set_config('app.permitir_alteracao_status_usuario', '', true);

  RETURN jsonb_build_object('reativados', to_jsonb(v_reativados), 'ignorados', v_ignorados);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_reativar_usuarios(uuid[], text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reativar_usuarios(uuid[], text) TO authenticated, service_role;

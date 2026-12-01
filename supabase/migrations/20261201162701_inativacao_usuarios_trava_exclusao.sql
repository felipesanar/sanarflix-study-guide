-- Fase 2 da iniciativa "inativar, não excluir" (spec em docs/superpowers/notes e memória do projeto).
--
-- Contexto: em 26/11/2026 a exclusão de 95 alunos da FAI em auth.users levou junto, por cascata,
-- respostas, notas TRI, simulados iniciados, sessões e caderno de erros. Esta migration é ADITIVA:
-- não muda a saída de nenhuma RPC existente e não apaga nem move dado.
--
--   1. public.users ganha status (ativo | inativo | anonimizado) + inativado_em + inativado_motivo.
--   2. validate_user_update passa a barrar mudança desses campos fora de service_role e das RPCs
--      administrativas (flag de transação). Sem isso, a policy "Usuário pode atualizar seu próprio
--      perfil" deixaria o próprio aluno reativar ou inativar a si mesmo.
--   3. Trava BEFORE DELETE em public.users e em auth.users: recusa excluir quem tem histórico de
--      simulados/respostas. Só pode ser contornada com a flag app.permitir_exclusao_usuario='on'
--      (reservada à futura anonimização e ao apagamento de cadastro sem dado).
--   4. usuario_possui_historico(uuid): o critério único, usado pela trava e pela edge function.
--   5. admin_inativar_usuarios(uuid[], text): inativa (status + login bloqueado + sessões revogadas).
--
-- Critério de "histórico" (decisão do plano): answer_progress, simulados_finalizados,
-- resultados_alunos_tri ou simulados_iniciados. Os demais fatos (sessões, caderno de erros...)
-- entram na Fase 7, junto com as FKs RESTRICT.

-- ---------------------------------------------------------------------------
-- 1. Colunas de status
-- ---------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'ativo',
  ADD COLUMN IF NOT EXISTS inativado_em timestamptz,
  ADD COLUMN IF NOT EXISTS inativado_motivo text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.users'::regclass AND conname = 'users_status_check') THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_status_check CHECK (status IN ('ativo', 'inativo', 'anonimizado'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.users'::regclass AND conname = 'users_status_inativado_em_check') THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_status_inativado_em_check CHECK (status = 'ativo' OR inativado_em IS NOT NULL);
  END IF;
END $$;

COMMENT ON COLUMN public.users.status IS
  'ativo | inativo | anonimizado. Inativo = sem acesso, histórico preservado (nunca excluir aluno com dado).';
COMMENT ON COLUMN public.users.inativado_em IS 'Quando o acesso foi encerrado (data efetiva, não necessariamente a do registro).';
COMMENT ON COLUMN public.users.inativado_motivo IS 'Texto livre: formatura, saída da IES, perda de acesso do semestre etc.';

-- ---------------------------------------------------------------------------
-- 2. validate_user_update: status só muda por service_role ou pelas RPCs (flag de transação)
--    Corpo idêntico ao de produção (conferido em 01/12/2026) + o bloco marcado como NOVO.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_user_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Allow service role to bypass all checks
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;

  -- NOVO: status de inativação só muda pelas RPCs administrativas (que ligam a flag na transação)
  IF (OLD.status IS DISTINCT FROM NEW.status
      OR OLD.inativado_em IS DISTINCT FROM NEW.inativado_em
      OR OLD.inativado_motivo IS DISTINCT FROM NEW.inativado_motivo)
     AND coalesce(current_setting('app.permitir_alteracao_status_usuario', true), '') <> 'on' THEN
    RAISE EXCEPTION 'O status do usuário só pode ser alterado pelas funções de inativação';
  END IF;

  -- Prevent changing primary id and email
  IF OLD.id IS DISTINCT FROM NEW.id THEN
    RAISE EXCEPTION 'Users cannot change their ID';
  END IF;
  IF OLD.email IS DISTINCT FROM NEW.email THEN
    RAISE EXCEPTION 'Users cannot change their email';
  END IF;

  -- Prevent changing institution (for everyone except admins and atendimento)
  IF OLD.id_ies IS DISTINCT FROM NEW.id_ies THEN
    IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'atendimento')) THEN
      RAISE EXCEPTION 'Users cannot change their institution (id_ies)';
    END IF;
  END IF;

  -- Semester change: set semestre_updated_at BEFORE any admin bypass
  IF OLD.semestre IS DISTINCT FROM NEW.semestre THEN
    IF (SELECT auth.uid()) = OLD.id THEN
      -- Owner: enforce 60-day cooldown
      IF OLD.semestre_updated_at IS NOT NULL
         AND OLD.semestre_updated_at > now() - interval '60 days' THEN
        RAISE EXCEPTION 'Alteração de semestre bloqueada. Você poderá alterar novamente após %.',
          to_char(OLD.semestre_updated_at + interval '60 days', 'DD/MM/YYYY');
      END IF;
      NEW.semestre_updated_at := now();
    ELSE
      -- Non-owner changing semester: must be admin or atendimento
      IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'atendimento')) THEN
        RAISE EXCEPTION 'Users cannot change another user semester';
      END IF;
      NEW.semestre_updated_at := now();
    END IF;
  END IF;

  -- Allow admins and atendimento to bypass remaining checks
  IF public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'atendimento') THEN RETURN NEW; END IF;

  -- Allow users to update their own name only
  IF OLD.nome IS DISTINCT FROM NEW.nome AND (SELECT auth.uid()) != OLD.id THEN
    RAISE EXCEPTION 'Users can only update their own profile';
  END IF;

  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Critério único de "usuário com histórico"
--    SECURITY DEFINER: a trava roda no contexto de quem exclui (ex.: supabase_auth_admin, via
--    auth.admin.deleteUser), que não tem SELECT nas tabelas de fato.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.usuario_possui_historico(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.answer_progress        WHERE user_id    = p_user_id)
      OR EXISTS (SELECT 1 FROM public.simulados_finalizados  WHERE user_id    = p_user_id)
      OR EXISTS (SELECT 1 FROM public.resultados_alunos_tri  WHERE student_id = p_user_id)
      OR EXISTS (SELECT 1 FROM public.simulados_iniciados    WHERE user_id    = p_user_id);
$function$;

REVOKE ALL ON FUNCTION public.usuario_possui_historico(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.usuario_possui_historico(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Trava BEFORE DELETE (só pode RECUSAR; nunca apaga nada)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bloquear_exclusao_usuario_com_historico()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF coalesce(current_setting('app.permitir_exclusao_usuario', true), '') = 'on' THEN
    RETURN OLD;
  END IF;

  IF public.usuario_possui_historico(OLD.id) THEN
    RAISE EXCEPTION 'Exclusão bloqueada: o usuário % possui histórico de simulados ou respostas. Inative o usuário em vez de excluir.', OLD.id
      USING ERRCODE = '23001',
            HINT = 'Use admin_inativar_usuarios(). Para apagar de verdade, anonimize (nunca exclua fatos).';
  END IF;

  RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION public.bloquear_exclusao_usuario_com_historico() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_bloquear_exclusao_usuario_com_historico ON public.users;
CREATE TRIGGER trg_bloquear_exclusao_usuario_com_historico
  BEFORE DELETE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_exclusao_usuario_com_historico();

DROP TRIGGER IF EXISTS trg_bloquear_exclusao_usuario_com_historico ON auth.users;
CREATE TRIGGER trg_bloquear_exclusao_usuario_com_historico
  BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_exclusao_usuario_com_historico();

-- ---------------------------------------------------------------------------
-- 5. Inativar (substitui "excluir" no fluxo administrativo)
--    Mesmo padrão de expire_temporary_accesses: banned_until em 2999-12-31 e sessões revogadas.
--    Não mexe em id_ies nem semestre: o vínculo do aluno fica como estava.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_inativar_usuarios(p_user_ids uuid[], p_motivo text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller     uuid := auth.uid();
  v_motivo     text := nullif(btrim(p_motivo), '');
  v_inativados uuid[] := ARRAY[]::uuid[];
  v_ignorados  jsonb := '[]'::jsonb;
  v_id         uuid;
  v_status     text;
BEGIN
  IF v_caller IS NULL OR NOT public.has_role(v_caller, 'admin') THEN
    RAISE EXCEPTION 'Permissão negada: apenas administradores podem inativar usuários' USING ERRCODE = '42501';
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
    ELSIF v_id = v_caller THEN
      v_ignorados := v_ignorados || jsonb_build_object('id', v_id, 'motivo', 'não é possível inativar a si mesmo');
    ELSIF public.has_role(v_id, 'admin') THEN
      v_ignorados := v_ignorados || jsonb_build_object('id', v_id, 'motivo', 'não é possível inativar um administrador');
    ELSIF v_status = 'inativo' THEN
      v_ignorados := v_ignorados || jsonb_build_object('id', v_id, 'motivo', 'já está inativo');
    ELSIF v_status = 'anonimizado' THEN
      v_ignorados := v_ignorados || jsonb_build_object('id', v_id, 'motivo', 'já está anonimizado');
    ELSE
      UPDATE public.users
         SET status = 'inativo', inativado_em = now(), inativado_motivo = v_motivo
       WHERE id = v_id;

      UPDATE auth.users SET banned_until = '2999-12-31 00:00:00+00'::timestamptz WHERE id = v_id;
      DELETE FROM auth.sessions WHERE user_id = v_id;

      INSERT INTO public.admin_audit_log (admin_id, action, target_user_id, metadata)
      VALUES (v_caller, 'inactivate_user', v_id, jsonb_build_object('motivo', v_motivo));

      v_inativados := v_inativados || v_id;
    END IF;
  END LOOP;

  PERFORM set_config('app.permitir_alteracao_status_usuario', '', true);

  RETURN jsonb_build_object('inativados', to_jsonb(v_inativados), 'ignorados', v_ignorados);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_inativar_usuarios(uuid[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_inativar_usuarios(uuid[], text) TO authenticated, service_role;

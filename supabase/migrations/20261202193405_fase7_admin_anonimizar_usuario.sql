-- Iniciativa "inativar, não excluir" — Fase 7: anonimização (a "exclusão real").
-- Decisão do João: exclusão real = anonimizar, nunca apagar fatos.
-- O que some: nome, e-mail, telefone, matrícula (public.users e auth.users),
-- metadados de cadastro, identidades e sessões (o login deixa de existir), e as
-- cópias do e-mail/nome em tabelas de apoio (mentoria, mural, study_progress,
-- dim_aluno_b2b*). O que fica intacto: answer_progress, simulados_*,
-- resultados_alunos_tri, aluno_vinculo_historico, consumo — tudo pelo mesmo id.
-- Irreversível. Um usuário por chamada, só admin, nunca a si mesmo nem a um admin.
-- Obs.: dim_aluno_b2b* vêm do Lake; se o Lake reenviar o aluno, ele volta com o
-- nome de lá (a anonimização do Lake é fora do Academy).

-- 1) validate_user_update: a troca de e-mail é proibida para todos exceto
--    service_role; a anonimização liga uma flag de transação para passar.
CREATE OR REPLACE FUNCTION public.validate_user_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Allow service role to bypass all checks
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;

  -- Anonimização (admin_anonimizar_usuario liga a flag só dentro da transação)
  IF coalesce(current_setting('app.anonimizando_usuario', true), '') = 'on' THEN RETURN NEW; END IF;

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

-- 2) A RPC
CREATE OR REPLACE FUNCTION public.admin_anonimizar_usuario(p_user_id uuid, p_motivo text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_caller     uuid := auth.uid();
  v_motivo     text := nullif(btrim(p_motivo), '');
  v_status     text;
  v_email_old  text;
  v_email_new  text;
  v_nome_new   text;
BEGIN
  IF v_caller IS NULL OR NOT public.has_role(v_caller, 'admin') THEN
    RAISE EXCEPTION 'Permissão negada: apenas administradores podem anonimizar usuários' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Informe o usuário' USING ERRCODE = '22023';
  END IF;
  IF p_user_id = v_caller THEN
    RAISE EXCEPTION 'Não é possível anonimizar a si mesmo' USING ERRCODE = '22023';
  END IF;
  IF public.has_role(p_user_id, 'admin') THEN
    RAISE EXCEPTION 'Não é possível anonimizar um administrador' USING ERRCODE = '22023';
  END IF;

  SELECT u.status, lower(u.email) INTO v_status, v_email_old
    FROM public.users u WHERE u.id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário não encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF v_status = 'anonimizado' THEN
    RETURN jsonb_build_object('anonimizado', false, 'motivo', 'já está anonimizado');
  END IF;

  v_email_new := 'anonimizado+' || p_user_id::text || '@anonimizado.invalid';
  v_nome_new  := 'Aluno anonimizado #' || upper(left(replace(p_user_id::text, '-', ''), 4));

  PERFORM set_config('app.anonimizando_usuario', 'on', true);
  PERFORM set_config('app.permitir_alteracao_status_usuario', 'on', true);

  UPDATE public.users
     SET nome = v_nome_new,
         email = v_email_new,
         telefone = NULL,
         telefone_updated_at = NULL,
         matricula_ra = NULL,
         status = 'anonimizado',
         inativado_em = coalesce(inativado_em, now()),
         inativado_motivo = coalesce(v_motivo, inativado_motivo)
   WHERE id = p_user_id;

  -- Login: e-mail irreconhecível, sem senha, sem metadados, banido, sem identidades/sessões.
  UPDATE auth.users
     SET email = v_email_new,
         phone = NULL,
         encrypted_password = '',
         raw_user_meta_data = '{}'::jsonb,
         banned_until = '2999-12-31 00:00:00+00'::timestamptz,
         confirmation_token = '', recovery_token = '',
         email_change = '', email_change_token_new = '',
         updated_at = now()
   WHERE id = p_user_id;
  DELETE FROM auth.identities      WHERE user_id = p_user_id;
  DELETE FROM auth.sessions        WHERE user_id = p_user_id;
  DELETE FROM auth.mfa_factors     WHERE user_id = p_user_id;
  DELETE FROM auth.one_time_tokens WHERE user_id = p_user_id;

  -- Cópias de dado pessoal em tabelas de apoio (não são fatos).
  DELETE FROM public.push_subscriptions WHERE user_id = p_user_id;
  DELETE FROM public.study_reminders    WHERE user_id = p_user_id;
  UPDATE public.study_progress SET user_email = v_email_new WHERE user_id = p_user_id;
  UPDATE public.user_access_expirations SET expirado_em = coalesce(expirado_em, now()) WHERE user_id = p_user_id;

  IF v_email_old IS NOT NULL THEN
    UPDATE public.mentoria_agenda_liberacoes  SET aluno_email = v_email_new WHERE lower(aluno_email) = v_email_old;
    UPDATE public.mentoria_eventos            SET aluno_email = v_email_new WHERE lower(aluno_email) = v_email_old;
    UPDATE public.mentoria_intervencao_alunos SET aluno_email = v_email_new WHERE lower(aluno_email) = v_email_old;
    UPDATE public.mentoria_sessoes            SET aluno_email = v_email_new WHERE lower(aluno_email) = v_email_old;
    UPDATE public.mentoria_sinalizacoes       SET aluno_email = v_email_new WHERE lower(aluno_email) = v_email_old;
    UPDATE public.mural_destinatarios         SET aluno_email = v_email_new WHERE lower(aluno_email) = v_email_old;
  END IF;
  UPDATE public.mentoria_vinculos      SET nome = v_nome_new, email_normalizado = v_email_new WHERE academy_user_id = p_user_id;
  UPDATE public.dim_aluno_b2b          SET nome = v_nome_new, email_normalizado = v_email_new WHERE academy_user_id = p_user_id;
  UPDATE public.dim_aluno_b2b_snapshot SET nome = v_nome_new, email_normalizado = v_email_new WHERE academy_user_id = p_user_id;

  INSERT INTO public.admin_audit_log (admin_id, action, target_user_id, metadata)
  VALUES (v_caller, 'anonymize_user', p_user_id, jsonb_build_object('motivo', v_motivo));

  PERFORM set_config('app.anonimizando_usuario', '', true);
  PERFORM set_config('app.permitir_alteracao_status_usuario', '', true);

  RETURN jsonb_build_object('anonimizado', true, 'nome', v_nome_new);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_anonimizar_usuario(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_anonimizar_usuario(uuid, text) TO authenticated, service_role;

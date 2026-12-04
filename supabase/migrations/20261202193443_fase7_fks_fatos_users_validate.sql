-- Iniciativa "inativar, não excluir" — Fase 7, passo 2 de 3: VALIDATE das FKs
-- (SHARE UPDATE EXCLUSIVE: não bloqueia leitura nem escrita). simulados_finalizados
-- fica NOT VALID (ver passo 1).
ALTER TABLE public.answer_progress           VALIDATE CONSTRAINT answer_progress_user_id_users_fkey;
ALTER TABLE public.answer_progress_historico VALIDATE CONSTRAINT answer_progress_historico_user_id_users_fkey;
ALTER TABLE public.simulados_iniciados       VALIDATE CONSTRAINT simulados_iniciados_user_id_users_fkey;

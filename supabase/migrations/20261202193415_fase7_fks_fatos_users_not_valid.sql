-- Iniciativa "inativar, não excluir" — Fase 7, passo 1 de 3: FKs dos fatos para
-- public.users com ON DELETE RESTRICT, criadas NOT VALID (lock curto; a checagem
-- vale para linhas novas e para todo DELETE em users a partir daqui).
-- simulados_finalizados fica NOT VALID de propósito (decisão do João, 02/12):
-- 18 linhas antigas apontam para usuários excluídos antes da trava e não são
-- apagadas. As demais são validadas no passo 2 (migration separada, para o
-- VALIDATE não segurar o lock do ADD).
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.answer_progress
  ADD CONSTRAINT answer_progress_user_id_users_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE public.answer_progress_historico
  ADD CONSTRAINT answer_progress_historico_user_id_users_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE public.simulados_iniciados
  ADD CONSTRAINT simulados_iniciados_user_id_users_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE public.simulados_finalizados
  ADD CONSTRAINT simulados_finalizados_user_id_users_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT NOT VALID;

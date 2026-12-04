-- Iniciativa "inativar, não excluir" — Fase 7, passo 3 de 3: remove as FKs antigas
-- para auth.users com ON DELETE CASCADE. Com elas, apagar o login levava junto
-- as respostas; agora o fato aponta para public.users com RESTRICT, e apagar o
-- login (que cascateia para public.users) é recusado enquanto houver fato.
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.answer_progress     DROP CONSTRAINT answer_progress_user_id_fkey;
ALTER TABLE public.simulados_iniciados DROP CONSTRAINT simulados_iniciados_user_id_fkey;

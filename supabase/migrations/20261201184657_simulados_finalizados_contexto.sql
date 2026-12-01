-- Fase 4 (inativar, não excluir): contexto congelado em simulados_finalizados.
--
-- Cada finalização guarda a IES e o semestre do aluno no instante em que ele
-- finalizou. Mudar o semestre/IES do aluno depois NÃO altera a linha.
--
-- contexto_origem:
--   'trigger'     gravado na finalização (dali em diante)
--   'historico'   backfill com valor de aluno_vinculo_historico na data
--   'atual'       backfill sem histórico na data: valor de users hoje
--                 (decisão do João, 01/12/2026: não há como saber o semestre
--                  desses alunos na época; manter como está no banco)
--   'sem_usuario' finalização órfã (usuário não existe): contexto nulo
--   'manual'      correção administrativa
-- A linha só muda com a flag de transação app.permitir_alteracao_contexto = 'on'.

ALTER TABLE public.simulados_finalizados
  ADD COLUMN id_ies_na_data   uuid,
  ADD COLUMN semestre_na_data integer,
  ADD COLUMN contexto_origem  text,
  ADD CONSTRAINT simulados_finalizados_contexto_origem_chk
    CHECK (contexto_origem IN ('trigger', 'historico', 'atual', 'sem_usuario', 'manual'));

COMMENT ON COLUMN public.simulados_finalizados.semestre_na_data IS
  'Semestre do aluno na finalização (congelado). Ver contexto_origem.';
COMMENT ON COLUMN public.simulados_finalizados.id_ies_na_data IS
  'IES do aluno na finalização (congelada). Ver contexto_origem.';

-- Backfill --------------------------------------------------------------------
UPDATE public.simulados_finalizados sf
   SET id_ies_na_data   = x.ies,
       semestre_na_data = x.sem,
       contexto_origem  = x.origem
  FROM (
    SELECT f.id,
           CASE WHEN u.id IS NULL THEN NULL
                ELSE coalesce(public.ies_na_data(f.user_id, f.finalizado_em), u.id_ies) END AS ies,
           CASE WHEN u.id IS NULL THEN NULL
                ELSE coalesce(public.semestre_na_data(f.user_id, f.finalizado_em), u.semestre) END AS sem,
           CASE WHEN u.id IS NULL THEN 'sem_usuario'
                WHEN public.semestre_na_data(f.user_id, f.finalizado_em) IS NOT NULL THEN 'historico'
                ELSE 'atual' END AS origem
      FROM public.simulados_finalizados f
      LEFT JOIN public.users u ON u.id = f.user_id
  ) x
 WHERE x.id = sf.id;

-- Trigger ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.congelar_contexto_simulado_finalizado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_ies uuid;
  v_sem integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF coalesce(current_setting('app.permitir_alteracao_contexto', true), '') <> 'on' THEN
      NEW.id_ies_na_data   := OLD.id_ies_na_data;
      NEW.semestre_na_data := OLD.semestre_na_data;
      NEW.contexto_origem  := OLD.contexto_origem;
    END IF;
    RETURN NEW;
  END IF;

  SELECT u.id_ies, u.semestre INTO v_ies, v_sem
    FROM public.users u WHERE u.id = NEW.user_id;

  IF NOT FOUND THEN
    NEW.id_ies_na_data   := NULL;
    NEW.semestre_na_data := NULL;
    NEW.contexto_origem  := 'sem_usuario';
  ELSE
    NEW.id_ies_na_data   := coalesce(public.ies_na_data(NEW.user_id, NEW.finalizado_em), v_ies);
    NEW.semestre_na_data := coalesce(public.semestre_na_data(NEW.user_id, NEW.finalizado_em), v_sem);
    NEW.contexto_origem  := 'trigger';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.congelar_contexto_simulado_finalizado() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_congelar_contexto_simulado_finalizado
  BEFORE INSERT OR UPDATE ON public.simulados_finalizados
  FOR EACH ROW EXECUTE FUNCTION public.congelar_contexto_simulado_finalizado();

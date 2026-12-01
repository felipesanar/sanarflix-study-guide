-- Fase 4 (inativar, não excluir): semestre congelado em resultados_alunos_tri.
--
-- semestre_no_simulado = semestre do aluno quando fez aquele simulado.
-- A IES já está congelada em college_id.
--
-- Data de referência por nota (a maioria das notas é de simulado presencial,
-- sem linha em simulados_finalizados):
--   1. semestre congelado da finalização (simulados_finalizados.semestre_na_data),
--      tentativa mais recente;
--   2. senão, semestre_na_data(aluno, data do simulado), com a data em
--      data_realizacao > data_encerramento > data_liberacao > created_at;
--   3. senão, semestre de users hoje ('atual'; decisão do João, 01/12/2026).
-- contexto_origem: 'trigger' | 'historico' | 'atual' | 'manual' (mesmo vocabulário
-- de simulados_finalizados; 'historico' cobre os itens 1 e 2 no backfill).
-- Recalibrar o TRI (delete + insert do simulado) recalcula pela mesma regra; o
-- resultado só muda nas notas 'atual' se o semestre do aluno tiver mudado.
-- A linha só muda com a flag de transação app.permitir_alteracao_contexto = 'on'.
-- Pré-requisito: 20261201184657_simulados_finalizados_contexto.

ALTER TABLE public.resultados_alunos_tri
  ADD COLUMN semestre_no_simulado integer,
  ADD COLUMN contexto_origem      text,
  ADD CONSTRAINT resultados_alunos_tri_contexto_origem_chk
    CHECK (contexto_origem IN ('trigger', 'historico', 'atual', 'sem_usuario', 'manual'));

COMMENT ON COLUMN public.resultados_alunos_tri.semestre_no_simulado IS
  'Semestre do aluno quando fez o simulado (congelado). Ver contexto_origem.';

-- Função de cálculo (usada no backfill e no trigger) ---------------------------
CREATE OR REPLACE FUNCTION public.semestre_no_simulado(p_user_id uuid, p_simulado_id uuid,
                                                       OUT semestre integer, OUT origem text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_ref timestamptz;
BEGIN
  SELECT sf.semestre_na_data, sf.contexto_origem INTO semestre, origem
    FROM public.simulados_finalizados sf
   WHERE sf.user_id = p_user_id AND sf.simulado_id = p_simulado_id
   ORDER BY sf.tentativa_numero DESC
   LIMIT 1;
  IF FOUND AND origem <> 'sem_usuario' THEN
    origem := CASE WHEN origem = 'atual' THEN 'atual' ELSE 'historico' END;
    RETURN;
  END IF;

  SELECT coalesce(sa.data_realizacao, sa.data_encerramento, sa.data_liberacao, sa.created_at)
    INTO v_ref
    FROM public.simulados_admin sa WHERE sa.id = p_simulado_id;

  semestre := public.semestre_na_data(p_user_id, v_ref);
  IF semestre IS NOT NULL THEN
    origem := 'historico';
    RETURN;
  END IF;

  SELECT u.semestre INTO semestre FROM public.users u WHERE u.id = p_user_id;
  origem := CASE WHEN FOUND THEN 'atual' ELSE 'sem_usuario' END;
END;
$function$;

REVOKE ALL ON FUNCTION public.semestre_no_simulado(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.semestre_no_simulado(uuid, uuid) TO service_role;

-- Backfill --------------------------------------------------------------------
UPDATE public.resultados_alunos_tri r
   SET (semestre_no_simulado, contexto_origem) =
       (SELECT c.semestre, c.origem FROM public.semestre_no_simulado(r.student_id, r.simulado_id) c);

-- Trigger ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.congelar_semestre_resultado_tri()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  c record;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF coalesce(current_setting('app.permitir_alteracao_contexto', true), '') <> 'on' THEN
      NEW.semestre_no_simulado := OLD.semestre_no_simulado;
      NEW.contexto_origem      := OLD.contexto_origem;
    END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO c FROM public.semestre_no_simulado(NEW.student_id, NEW.simulado_id);
  NEW.semestre_no_simulado := c.semestre;
  NEW.contexto_origem      := 'trigger';
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.congelar_semestre_resultado_tri() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_congelar_semestre_resultado_tri
  BEFORE INSERT OR UPDATE ON public.resultados_alunos_tri
  FOR EACH ROW EXECUTE FUNCTION public.congelar_semestre_resultado_tri();

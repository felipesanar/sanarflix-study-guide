-- Fase 3 (inativar, não excluir): histórico de vínculo do aluno (SCD tipo 2).
--
-- Cada linha diz em que IES, semestre e status o aluno estava num intervalo
-- [vigente_de, vigente_ate). A linha aberta (vigente_ate nulo) é o estado de hoje
-- e deve bater com public.users. Sem FK para users: o histórico sobrevive ao usuário.
--
-- Fonte (decisão do João, 01/12/2026): só o Academy. O dim_aluno_b2b_snapshot do Lake
-- NÃO é usado: o semestre do Lake diverge do users.semestre em ~10% dos alunos casados
-- e tem saltos em massa (05/10, 13/10) que não existem no Academy.
--
-- Backfill (origem = 'inferido'), por usuário, com as datas que o Academy tem:
--   auth.users.created_at  -> início do histórico
--   users.semestre_updated_at -> antes dela o semestre é desconhecido (NULL)
--   users.inativado_em      -> antes dela o status era 'ativo'
-- A IES é a de hoje em todo o histórico inferido (o Academy não guarda a data/valor antigo).
-- Do backfill em diante, o trigger grava as mudanças com origem = 'trigger'.

-- 1. Tabela --------------------------------------------------------------------
CREATE TABLE public.aluno_vinculo_historico (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     uuid        NOT NULL,
  id_ies      uuid,
  semestre    integer,
  status      text,
  vigente_de  timestamptz NOT NULL,
  vigente_ate timestamptz,
  origem      text        NOT NULL,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aluno_vinculo_historico_origem_chk
    CHECK (origem IN ('trigger', 'snapshot_lake', 'inferido', 'manual')),
  CONSTRAINT aluno_vinculo_historico_intervalo_chk
    CHECK (vigente_ate IS NULL OR vigente_ate >= vigente_de)
);

COMMENT ON TABLE public.aluno_vinculo_historico IS
  'Histórico de vínculo do aluno (IES, semestre, status) por período. Linha aberta = estado atual de public.users. Sem FK de propósito.';
COMMENT ON COLUMN public.aluno_vinculo_historico.semestre IS
  'NULL = semestre desconhecido no período (antes da última troca registrada, sem valor antigo).';

CREATE UNIQUE INDEX aluno_vinculo_historico_aberta_uidx
  ON public.aluno_vinculo_historico (user_id) WHERE vigente_ate IS NULL;
CREATE INDEX aluno_vinculo_historico_user_de_idx
  ON public.aluno_vinculo_historico (user_id, vigente_de);

ALTER TABLE public.aluno_vinculo_historico ENABLE ROW LEVEL SECURITY;
-- Sem policies: só service_role e funções SECURITY DEFINER leem/escrevem.
REVOKE ALL ON TABLE public.aluno_vinculo_historico FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.aluno_vinculo_historico TO service_role;

-- 2. Trigger -------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_vinculo_historico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_agora timestamptz := now();
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.aluno_vinculo_historico
       SET vigente_ate = greatest(v_agora, vigente_de)
     WHERE user_id = OLD.id AND vigente_ate IS NULL;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.id_ies IS NOT DISTINCT FROM NEW.id_ies
     AND OLD.semestre IS NOT DISTINCT FROM NEW.semestre
     AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  -- Mais de uma mudança na mesma transação: corrige a linha aberta nesta transação
  -- em vez de criar intervalo de duração zero.
  UPDATE public.aluno_vinculo_historico
     SET id_ies = NEW.id_ies, semestre = NEW.semestre, status = NEW.status
   WHERE user_id = NEW.id AND vigente_ate IS NULL AND vigente_de = v_agora;
  IF FOUND THEN
    RETURN NEW;
  END IF;

  UPDATE public.aluno_vinculo_historico
     SET vigente_ate = greatest(v_agora, vigente_de)
   WHERE user_id = NEW.id AND vigente_ate IS NULL;

  INSERT INTO public.aluno_vinculo_historico (user_id, id_ies, semestre, status, vigente_de, origem)
  VALUES (NEW.id, NEW.id_ies, NEW.semestre, NEW.status, v_agora, 'trigger');

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_vinculo_historico() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_vinculo_historico_ins_upd
  AFTER INSERT OR UPDATE OF id_ies, semestre, status ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.registrar_vinculo_historico();

CREATE TRIGGER trg_vinculo_historico_del
  AFTER DELETE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.registrar_vinculo_historico();

-- 3. Backfill (origem = 'inferido') --------------------------------------------
WITH base AS (
  SELECT u.id, u.id_ies, u.semestre, u.status,
         u.semestre_updated_at, u.inativado_em, a.created_at
    FROM public.users u
    JOIN auth.users a ON a.id = u.id
),
marcos AS (
  SELECT id, created_at AS t FROM base
  UNION
  SELECT id, semestre_updated_at FROM base WHERE semestre_updated_at > created_at
  UNION
  SELECT id, inativado_em FROM base WHERE inativado_em > created_at
),
segmentos AS (
  SELECT m.id, m.t AS vigente_de,
         lead(m.t) OVER (PARTITION BY m.id ORDER BY m.t) AS vigente_ate
    FROM marcos m
)
INSERT INTO public.aluno_vinculo_historico (user_id, id_ies, semestre, status, vigente_de, vigente_ate, origem)
SELECT s.id,
       b.id_ies,
       CASE WHEN b.semestre_updated_at IS NULL OR s.vigente_de >= b.semestre_updated_at
            THEN b.semestre END,
       CASE WHEN b.inativado_em IS NOT NULL AND s.vigente_de < b.inativado_em
            THEN 'ativo' ELSE b.status END,
       s.vigente_de,
       s.vigente_ate,
       'inferido'
  FROM segmentos s
  JOIN base b ON b.id = s.id;

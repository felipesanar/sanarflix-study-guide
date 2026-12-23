-- Conferência do legado — plano "Simulados canônicos + Angoff", Fase 0.
-- Projeto de produção: gvqvrmkizemwsasmupmo. SÓ LEITURA (um único SELECT).
--
-- COMO USAR, em cada fase que escreve no banco:
--   1. rodar imediatamente ANTES de aplicar;
--   2. rodar imediatamente DEPOIS;
--   3. `assinatura_geral` precisa ser idêntica nas duas.
-- Comparar também com a linha de base (arquivo ...-checksum-legado-base.md).
--
-- "Legado" = simulados criados antes do corte abaixo. NÃO MUDAR O CORTE.
-- Simulados novos (inclusive de teste) ficam fora.
--
-- A produção está viva. Contra a linha de base, uma diferença pode ser uso normal
-- (aluno respondendo, importação de respostas, anulação, edição no admin).
-- O `detalhe` tem uma linha por simulado, para achar qual mudou:
--
--   id | situação | q=<questões>:<hash> | adm=<hash> | ap=<respostas>:<certas>:<hash>
--       | ta=<notas TRI de aluno>:<hash> | ti=<notas TRI de IES>:<hash>
--
--   situação: A = ainda aberto no corte (ativo e sem encerramento passado), F = fechado.
--   F não garante que não muda: importação de respostas escreve em simulado encerrado.
--
-- Só entram as colunas que existiam em 22/12/2026. Colunas novas não alteram o hash.
-- `updated_at` fica fora do hash porque há gatilho que o mexe em qualquer UPDATE
-- (o backfill da Fase 1b vai mexer nele nas 300 questões e nos 3 simulados da família
-- do 2º UVA). Ele aparece em `ultima_escrita_*`, para nenhuma escrita passar sem ser vista.

with
corte as (
  select timestamptz '2026-12-22 14:00:00+00' as em
),
legado as (
  select s.* from public.simulados_admin s, corte c
  where coalesce(s.created_at, '-infinity'::timestamptz) < c.em
),
adm as (
  select s.id,
    case when s.status = 'ativo'
          and (s.data_encerramento is null or s.data_encerramento > (select em from corte))
         then 'A' else 'F' end as situacao,
    md5(row(
      s.id, s.nome, s.descricao,
      extract(epoch from s.data_liberacao), extract(epoch from s.data_encerramento),
      s.duracao_minutos, s.status, extract(epoch from s.created_at), s.created_by,
      s.ies_ids, s.liberacao_desempenho, extract(epoch from s.data_liberacao_desempenho),
      s.simulado_pai_id, s.modalidade, extract(epoch from s.data_realizacao),
      extract(epoch from s.data_agendada_original), s.type,
      s.prova_oficial, s.prova_oficial_liberada_aluno
    )::text) as h
  from legado s
),
q as (
  select q.simulado_id as id,
    count(*) as n,
    md5(string_agg(md5(row(
      q.id, q.simulado_id, q.ordem, q.enunciado,
      q.alternativa_a, q.alternativa_b, q.alternativa_c, q.alternativa_d, q.alternativa_e,
      q.correta, q.comentario, extract(epoch from q.created_at), q.imagem,
      q.feedback_corretas, q.observacao, q.numero_questao, q.grande_area,
      q.especialidade, q.tema, q.competencia, q.anulada, q.imagem_comentario, q.imagem_2
    )::text), '' order by q.id)) as h
  from public.questoes_simulado q
  where q.simulado_id in (select id from legado)
  group by q.simulado_id
),
ap as (
  -- ~1,5 milhão de linhas: soma de hashes por linha (não precisa ordenar).
  select a.simulado as id,
    count(*) as n,
    count(*) filter (where a.correct) as certas,
    md5(sum(('x' || left(md5(row(
      a.answer_id, a.correct, a.question_id, a.resposta_usuario,
      a.simulado, a."respondida?", a.user_id
    )::text), 12))::bit(48)::bigint)::text) as h
  from public.answer_progress a
  where a.simulado in (select id from legado)
  group by a.simulado
),
ta as (
  select r.simulado_id as id,
    count(*) as n,
    md5(string_agg(md5(row(
      r.student_id, r.college_id, r.theta, r.score_enamed, r.score_proprio, r.std_error,
      r.is_proficient_enamed, r.is_proficient_proprio, r.num_items_answered, r.num_correct,
      r.proportion_correct, r.is_extreme, r.simulado_id, r.semestre_no_simulado,
      r.contexto_origem
    )::text), '' order by r.student_id)) as h
  from public.resultados_alunos_tri r
  where r.simulado_id in (select id from legado)
  group by r.simulado_id
),
ti as (
  select r.simulado_id as id,
    count(*) as n,
    md5(string_agg(md5(row(
      r.college_id, r.num_students, r.num_proficient, r.pcp, r.concept, r.is_restricted,
      r.sanctions, r.mean_score, r.median_score, r.std_score, r.min_score, r.max_score,
      r.simulado_id
    )::text), '' order by r.college_id)) as h
  from public.resultados_ies_tri r
  where r.simulado_id in (select id from legado)
  group by r.simulado_id
),
linhas as (
  select adm.id,
    concat_ws('|',
      adm.id::text,
      adm.situacao,
      'q='   || coalesce(q.n, 0)  || ':' || coalesce(left(q.h, 12), '-'),
      'adm=' || left(adm.h, 12),
      'ap='  || coalesce(ap.n, 0) || ':' || coalesce(ap.certas, 0) || ':' || coalesce(left(ap.h, 12), '-'),
      'ta='  || coalesce(ta.n, 0) || ':' || coalesce(left(ta.h, 12), '-'),
      'ti='  || coalesce(ti.n, 0) || ':' || coalesce(left(ti.h, 12), '-')
    ) as linha,
    coalesce(q.n, 0) as q_n,
    coalesce(ap.n, 0) as ap_n,
    coalesce(ap.certas, 0) as ap_certas,
    coalesce(ta.n, 0) as ta_n,
    coalesce(ti.n, 0) as ti_n
  from adm
  left join q  on q.id  = adm.id
  left join ap on ap.id = adm.id
  left join ta on ta.id = adm.id
  left join ti on ti.id = adm.id
)
select
  now() as rodado_em,
  count(*) as simulados,
  sum(q_n) as questoes,
  sum(ap_n) as respostas,
  sum(ap_certas) as respostas_certas,
  sum(ta_n) as notas_tri_aluno,
  sum(ti_n) as notas_tri_ies,
  (select max(q2.updated_at) from public.questoes_simulado q2
     where q2.simulado_id in (select id from legado)) as ultima_escrita_questoes,
  (select max(updated_at) from legado) as ultima_escrita_simulados,
  md5(string_agg(linha, E'\n' order by id)) as assinatura_geral,
  string_agg(linha, E'\n' order by id) as detalhe
from linhas;

-- Teste da Fase 1b (backfill H/2026). SÓ EM BANCO VAZIO E DESCARTÁVEL.
--
-- Ordem: bloco ESQUEMA de 2026-12-22-canonicos-fase1-teste.sql, migration da Fase 1,
-- bloco FAMILIA daqui, migration da Fase 1b, bloco TESTES daqui.

-- >>> FAMILIA
create table public.resultados_ies_tri (
  college_id uuid not null, simulado_id uuid not null references public.simulados_admin (id),
  primary key (college_id, simulado_id)
);

insert into public.simulados_admin (id, nome, duracao_minutos, status) values
  ('7d635b95-b20f-4b7e-a448-e02cccdfa3ea', 'UVA', 300, 'ativo'),
  ('8dcfec79-d71d-447e-929e-570019e9b99f', 'USCS', 300, 'ativo'),
  ('8a64e106-329d-4166-b3c8-ee92c02e9f15', 'FUNEPE', 300, 'encerrado');

-- Três cópias iguais; 16 questões com imagem em URL própria (FUNEPE usa a pasta da USCS).
insert into public.questoes_simulado (simulado_id, ordem, numero_questao, enunciado, alternativa_a,
  alternativa_b, alternativa_c, alternativa_d, correta, comentario, competencia, grande_area, imagem)
select s.id, n, n, 'Enunciado ' || n, 'a', 'b', 'c', 'd', 'B', 'com ' || n, '', 'Cirurgia',
  case when n <= 16 then 'https://x/imagensSimulado/' ||
    case when s.nome = 'UVA' then 'uva' else 'uscs' end || '/' || n || '.png?v=1' end
from public.simulados_admin s cross join generate_series(1, 100) n
where s.nome in ('UVA', 'USCS', 'FUNEPE');

insert into public.answer_progress (correct, question_id, simulado, user_id)
  select true, q.id, q.simulado_id, '00000000-0000-0000-0000-0000000000b1'
  from public.questoes_simulado q where q.simulado_id <> '00000000-0000-0000-0000-0000000000c1';

-- Foto das colunas que já existiam, sem updated_at.
create table teste.foto_1b as select
  (select md5(string_agg(md5((to_jsonb(q) - 'updated_at' - 'questao_canonica_id')::text), '' order by q.id))
     from public.questoes_simulado q) as h_q,
  (select md5(string_agg(md5((to_jsonb(s) - 'updated_at' - 'canonico_id' - 'modo_tri')::text), '' order by s.id))
     from public.simulados_admin s) as h_s,
  (select md5(string_agg(md5(a::text), '' order by a.answer_id)) from public.answer_progress a) as h_ap;

-- >>> TESTES
create or replace function teste.ok(p boolean, p_nome text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'FALHOU: %', p_nome; end if;
  raise notice 'ok  %', p_nome;
end $$;
create or replace function teste.falha(p_sql text, p_msg text, p_nome text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like '%' || p_msg || '%' then raise notice 'ok  bloqueia: %', p_nome; return; end if;
    raise exception 'FALHOU: % — erro inesperado: %', p_nome, sqlerrm;
  end;
  raise exception 'FALHOU: % — deveria ter sido bloqueado', p_nome;
end $$;

select teste.ok((select count(*) = 1 and bool_and(codigo = 'H' and ano = 2026 and angoff_questoes = 65
  and status = 'publicado' and nome_interno = 'Simulado H 2026') from public.simulados_canonicos),
  'canônico H/2026 publicado com Angoff 65');
select teste.ok((select count(*) = 100 and min(numero) = 1 and max(numero) = 100
  from public.questoes_canonicas), '100 questões canônicas');
select teste.ok((select count(*) = 16 and bool_and(imagem like '%/uva/%') from public.questoes_canonicas
  where imagem is not null), 'imagens do canônico são as do 2º UVA');
select teste.ok((select count(*) = 3 and bool_and(modo_tri = 'angoff' and canonico_id is not null)
  from public.simulados_admin where nome in ('UVA', 'USCS', 'FUNEPE')), '3 simulados vinculados em modo angoff');
select teste.ok((select count(*) = 300 and bool_and(c.numero = q.numero_questao and c.enunciado = q.enunciado)
  from public.questoes_simulado q join public.questoes_canonicas c on c.id = q.questao_canonica_id),
  '300 cópias ligadas pelo número e enunciado');
select teste.ok((select canonico_id is null and modo_tri = 'sem_angoff' from public.simulados_admin
  where nome = 'Legado'), 'outro legado intocado');
select teste.ok(
  (select md5(string_agg(md5((to_jsonb(q) - 'updated_at' - 'questao_canonica_id')::text), '' order by q.id))
     from public.questoes_simulado q) = f.h_q
  and (select md5(string_agg(md5((to_jsonb(s) - 'updated_at' - 'canonico_id' - 'modo_tri')::text), '' order by s.id))
     from public.simulados_admin s) = f.h_s
  and (select md5(string_agg(md5(a::text), '' order by a.answer_id)) from public.answer_progress a) = f.h_ap,
  'colunas antigas e respostas idênticas') from teste.foto_1b f;
select teste.ok(coalesce(current_setting('app.propagando_canonico', true), '') <> 'on',
  'a flag não fica ligada depois da migration');

-- Depois do vínculo valem as travas da Fase 1.
select teste.falha($$update public.questoes_simulado set enunciado = 'z'
  where simulado_id = '8a64e106-329d-4166-b3c8-ee92c02e9f15' and numero_questao = 1$$,
  'questao_vinculada', 'editar a cópia direto');
select teste.falha($$update public.questoes_canonicas set correta = 'C' where numero = 1$$,
  'gabarito_travado', 'mudar gabarito do H/2026, que já tem respostas');

-- Correção de comentário propaga para as três.
update public.questoes_canonicas set comentario = 'revisto' where numero = 1;
select teste.ok((select count(*) = 3 and bool_and(comentario = 'revisto') from public.questoes_simulado q
  where q.questao_canonica_id = (select id from public.questoes_canonicas where numero = 1)),
  'correção no canônico chega às três cópias');

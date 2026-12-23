-- Teste da Fase 1 dos simulados canônicos.
--
-- SÓ EM BANCO VAZIO E DESCARTÁVEL (PGlite ou Postgres local). NUNCA em produção:
-- o arquivo cria um esquema mínimo que imita as tabelas atuais.
--
-- Ordem: bloco ESQUEMA, depois a migration 20261222171911, depois o bloco TESTES.

-- >>> ESQUEMA
do $$ begin
  if to_regclass('public.simulados_admin') is not null then
    raise exception 'este teste só roda num banco vazio';
  end if;
end $$;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;

-- Default ACL igual ao de produção.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create type public.app_role as enum ('admin', 'aluno', 'gestor');
create table public.user_roles (user_id uuid, role public.app_role);
create function public.has_role(_user_id uuid, _role public.app_role) returns boolean
  language sql stable security definer set search_path to 'public'
  as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

create table public.users (id uuid primary key);

create table public.simulados_admin (
  id uuid primary key default gen_random_uuid(), nome text not null, descricao text,
  data_liberacao timestamptz, data_encerramento timestamptz, duracao_minutos integer not null,
  status text not null default 'aguardando' check (status in ('ativo', 'aguardando', 'encerrado')),
  created_at timestamptz default now(), updated_at timestamptz default now(),
  created_by uuid references auth.users (id), ies_ids uuid[] not null default '{}',
  liberacao_desempenho text not null default 'imediato', data_liberacao_desempenho timestamptz,
  simulado_pai_id uuid references public.simulados_admin (id) on delete set null,
  modalidade text check (modalidade is null or modalidade in ('online', 'presencial')),
  data_realizacao timestamptz, data_agendada_original timestamptz, type text,
  prova_oficial boolean not null default false,
  prova_oficial_liberada_aluno boolean not null default false
);

create table public.questoes_simulado (
  id uuid primary key default gen_random_uuid(),
  simulado_id uuid not null references public.simulados_admin (id) on delete cascade,
  ordem integer not null, enunciado text not null, alternativa_a text not null,
  alternativa_b text not null, alternativa_c text not null, alternativa_d text not null,
  alternativa_e text, correta text not null check (correta in ('A', 'B', 'C', 'D', 'E')),
  comentario text, created_at timestamptz default now(), updated_at timestamptz default now(),
  imagem text, feedback_corretas text, observacao text, numero_questao integer, grande_area text,
  especialidade text, tema text, competencia text, anulada boolean not null default false,
  imagem_comentario text, imagem_2 text
);

create function public.update_simulados_updated_at() returns trigger language plpgsql
  set search_path to '' as $$ begin new.updated_at = now(); return new; end $$;
create function public.normalize_grande_area(raw text) returns text language sql immutable
  set search_path to 'public' as $$
  select case when raw is null or trim(raw) = '' then null
              when trim(raw) = 'Ginecologia' then 'Ginecologia e Obstetrícia'
              else trim(raw) end $$;
create function public.tg_normalize_questoes_grande_area() returns trigger language plpgsql
  set search_path to 'public'
  as $$ begin new.grande_area := public.normalize_grande_area(new.grande_area); return new; end $$;

create trigger trg_normalize_grande_area before insert or update of grande_area
  on public.questoes_simulado for each row execute function public.tg_normalize_questoes_grande_area();
create trigger trigger_update_questoes_updated_at before update on public.questoes_simulado
  for each row execute function public.update_simulados_updated_at();
create trigger trigger_update_simulados_updated_at before update on public.simulados_admin
  for each row execute function public.update_simulados_updated_at();

alter table public.simulados_admin enable row level security;
alter table public.questoes_simulado enable row level security;
create policy adm on public.simulados_admin for all
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy adm on public.questoes_simulado for all
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create table public.answer_progress (
  answer_id uuid primary key default gen_random_uuid(), correct boolean not null,
  question_id uuid not null references public.questoes_simulado (id), resposta_usuario text,
  simulado uuid not null references public.simulados_admin (id) on delete cascade,
  "respondida?" boolean, user_id uuid references public.users (id)
);
create table public.resultados_alunos_tri (
  student_id uuid not null, simulado_id uuid not null references public.simulados_admin (id),
  score_proprio double precision, primary key (student_id, simulado_id)
);
create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(), admin_id uuid not null, action text not null,
  target_user_id uuid, metadata jsonb default '{}', created_at timestamptz not null default now()
);

create function public.admin_anular_questao(p_questao_id uuid, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_q record; v_recount int;
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then raise exception 'admin role required'; end if;
  select id, simulado_id, numero_questao, anulada into v_q
    from public.questoes_simulado where id = p_questao_id for update;
  if not found then raise exception 'questão não encontrada'; end if;
  if v_q.anulada is true then raise exception 'questão já anulada'; end if;
  update public.questoes_simulado set anulada = true where id = p_questao_id;
  with upd as (update public.answer_progress set correct = true
    where question_id = p_questao_id and correct is distinct from true returning 1)
  select count(*) into v_recount from upd;
  insert into public.admin_audit_log (admin_id, action, metadata)
  values (auth.uid(), 'anular_questao', jsonb_build_object('questao_id', v_q.id, 'motivo', p_motivo));
  return jsonb_build_object('questao_id', v_q.id, 'simulado_id', v_q.simulado_id,
    'respostas_recontabilizadas', v_recount);
end $$;

-- Dados de legado, anteriores à migration.
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1');
insert into public.user_roles values ('00000000-0000-0000-0000-0000000000a1', 'admin');
insert into public.users values ('00000000-0000-0000-0000-0000000000b1');
insert into public.simulados_admin (id, nome, duracao_minutos, status, ies_ids)
  values ('00000000-0000-0000-0000-0000000000c1', 'Legado', 300, 'encerrado',
          array['00000000-0000-0000-0000-0000000000d1']::uuid[]);
insert into public.questoes_simulado (simulado_id, ordem, numero_questao, enunciado, alternativa_a,
  alternativa_b, alternativa_c, alternativa_d, correta)
select '00000000-0000-0000-0000-0000000000c1', n, n, 'Q' || n, 'a', 'b', 'c', 'd', 'A'
  from generate_series(1, 10) n;

create schema teste;
create table teste.foto as
  select md5(string_agg(md5(q::text), '' order by q.id)) as q,
         (select md5(s::text) from public.simulados_admin s) as s
  from public.questoes_simulado q;

-- >>> TESTES
grant usage on schema teste to authenticated, anon;
grant select on teste.foto to authenticated;

create function teste.ok(p boolean, p_nome text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'FALHOU: %', p_nome; end if;
  raise notice 'ok  %', p_nome;
end $$;
create function teste.falha(p_sql text, p_msg text, p_nome text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like '%' || p_msg || '%' then raise notice 'ok  bloqueia: %', p_nome; return; end if;
    raise exception 'FALHOU: % — erro inesperado: %', p_nome, sqlerrm;
  end;
  raise exception 'FALHOU: % — deveria ter sido bloqueado', p_nome;
end $$;
create function teste.id(p_nome text) returns uuid language sql as $$
  select id from public.simulados_admin where nome = p_nome $$;
create function teste.canonico(p_codigo text) returns uuid language sql as $$
  select id from public.simulados_canonicos where codigo = p_codigo $$;
create function teste.qc(p_codigo text, p_numero int) returns uuid language sql as $$
  select q.id from public.questoes_canonicas q join public.simulados_canonicos c on c.id = q.canonico_id
  where c.codigo = p_codigo and q.numero = p_numero $$;
create function teste.questoes(p_n int) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('numero', n, 'enunciado', 'Q' || n, 'alternativa_a', 'a',
    'alternativa_b', 'b', 'alternativa_c', 'c', 'alternativa_d', 'd', 'correta', 'A',
    'grande_area', 'Ginecologia')) from generate_series(1, p_n) n $$;
-- Mapa invertido: aplicação 1 = canônica 10.
create function teste.mapa_invertido(p_n int) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('numero_aplicacao', n, 'numero_canonico', p_n + 1 - n))
  from generate_series(1, p_n) n $$;
create function teste.criar(p_nome text, p_codigo text, p_extra text default '') returns text
language sql as $$
  select format('select public.admin_criar_simulado_vinculado(p_nome => %L, p_duracao_minutos => 300,
    p_status => ''ativo'', p_ies_ids => array[''00000000-0000-0000-0000-0000000000d1'']::uuid[],
    p_canonico_id => %L%s)', p_nome, teste.canonico(p_codigo), p_extra) $$;

-- Legado intocado pela migration.
select teste.ok(
  (select md5(string_agg(md5(row(q.id, q.simulado_id, q.ordem, q.enunciado, q.alternativa_a,
      q.alternativa_b, q.alternativa_c, q.alternativa_d, q.alternativa_e, q.correta, q.comentario,
      q.created_at, q.updated_at, q.imagem, q.feedback_corretas, q.observacao, q.numero_questao,
      q.grande_area, q.especialidade, q.tema, q.competencia, q.anulada, q.imagem_comentario,
      q.imagem_2)::text), '' order by q.id)) from public.questoes_simulado q)
  = (select q from teste.foto), 'migration não altera as questões existentes');
select teste.ok((select canonico_id is null and modo_tri = 'sem_angoff' and not ordem_personalizada
  from public.simulados_admin where nome = 'Legado'), 'legado fica sem canônico');

-- Privilégios.
select teste.ok(not has_table_privilege('anon', 'public.simulados_canonicos', 'select')
  and not has_table_privilege('anon', 'public.questoes_canonicas', 'select'), 'anon não lê canônico');
select teste.ok(has_table_privilege('authenticated', 'public.questoes_canonicas', 'select')
  and not has_table_privilege('authenticated', 'public.questoes_canonicas', 'insert')
  and not has_table_privilege('authenticated', 'public.questoes_canonicas', 'update')
  and not has_table_privilege('authenticated', 'public.questoes_canonicas', 'delete'),
  'authenticated só lê a tabela');
select teste.ok(not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname ~ 'canonic|vinculado' and has_function_privilege('anon', p.oid, 'execute')),
  'anon não executa nenhuma função nova');
select teste.ok(not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname ~ '^tg_(validar|proteger|propagar)' and has_function_privilege('authenticated', p.oid, 'execute')),
  'authenticated não executa função de gatilho');

set role authenticated;

-- Quem não é admin.
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select teste.falha($$select public.admin_criar_canonico('Z', 2026, 'z', teste.questoes(1))$$,
  'admin role required', 'não-admin não cria canônico');

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';

-- Canônico.
select teste.falha($$select public.admin_criar_canonico('Z', 2026, 'z',
  '[{"numero":2,"enunciado":"x","alternativa_a":"a","alternativa_b":"b","alternativa_c":"c","alternativa_d":"d","correta":"A"}]')$$,
  'numeracao_invalida', 'numeração que não começa em 1');
select teste.falha($$select public.admin_criar_canonico('Z', 2026, 'z', teste.questoes(10), null, 11)$$,
  'angoff_invalido', 'Angoff maior que o número de questões');
select teste.ok((select count(*) = 0 from public.simulados_canonicos), 'criação que falha não deixa resto');
select public.admin_criar_canonico('H', 2026, 'Simulado H', teste.questoes(10), null, 6);
select public.admin_criar_canonico('S', 2026, 'Sem Angoff', teste.questoes(10));
select teste.ok((select bool_and(grande_area = 'Ginecologia e Obstetrícia') from public.questoes_canonicas),
  'grande_area normalizada no canônico');

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select teste.ok((select count(*) = 0 from public.questoes_canonicas), 'RLS esconde o canônico de não-admin');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';

-- Vinculado e especial.
select teste.falha(teste.criar('V', 'H'), 'canonico_nao_publicado', 'aplicação de canônico em rascunho');
select public.admin_definir_status_canonico(teste.canonico('H'), 'publicado');
select public.admin_definir_status_canonico(teste.canonico('S'), 'publicado');

do $$ begin execute teste.criar('V', 'H'); end $$;
select teste.ok((select count(*) = 10 and bool_and(q.ordem = c.numero and q.numero_questao = c.numero
    and q.enunciado = c.enunciado and q.correta = c.correta and not q.anulada)
  from public.questoes_simulado q join public.questoes_canonicas c on c.id = q.questao_canonica_id
  where q.simulado_id = teste.id('V')), 'vinculado: 10 cópias na ordem do canônico');
select teste.ok((select modo_tri = 'angoff' and not ordem_personalizada and canonico_id = teste.canonico('H')
  from public.simulados_admin where nome = 'V'), 'canônico com Angoff: modo padrão é angoff');

do $$ begin execute teste.criar('E', 'H', format(', p_mapa => %L::jsonb', teste.mapa_invertido(10))); end $$;
select teste.ok((select count(*) = 10 and bool_and(q.ordem = 11 - c.numero and q.numero_questao = 11 - c.numero)
  from public.questoes_simulado q join public.questoes_canonicas c on c.id = q.questao_canonica_id
  where q.simulado_id = teste.id('E')), 'especial: ordem invertida respeitada');
select teste.ok((select ordem_personalizada from public.simulados_admin where nome = 'E'),
  'especial marcado como ordem própria');

select teste.falha(teste.criar('X', 'H', format(', p_mapa => %L::jsonb', teste.mapa_invertido(9))),
  'mapa_invalido', 'mapa que não cobre todas');
select teste.falha(teste.criar('X', 'H', format(', p_mapa => %L::jsonb',
    jsonb_set(teste.mapa_invertido(10), '{0,numero_canonico}', '1'))),
  'mapa_invalido', 'mapa com questão repetida');
select teste.falha(teste.criar('X', 'S', ', p_modo_tri => ''angoff'''),
  'modo_tri_invalido', 'modo angoff em canônico sem Angoff');
select teste.ok(teste.id('X') is null, 'criação bloqueada não deixa aplicação órfã');
do $$ begin execute teste.criar('VS', 'S'); end $$;
select teste.ok((select modo_tri = 'sem_angoff' from public.simulados_admin where nome = 'VS'),
  'canônico sem Angoff: modo padrão é sem_angoff');

-- Escrita direta do cliente (o admin tem policy ALL nas duas tabelas).
select teste.falha($$update public.questoes_simulado set enunciado = 'outro' where simulado_id = teste.id('V')$$,
  'questao_vinculada', 'editar conteúdo da cópia');
select teste.falha($$update public.questoes_simulado set questao_canonica_id = null where simulado_id = teste.id('V')$$,
  'questao_vinculada', 'soltar o ponteiro');
select teste.falha($$insert into public.questoes_simulado (simulado_id, ordem, enunciado, alternativa_a,
  alternativa_b, alternativa_c, alternativa_d, correta) values (teste.id('V'), 11, 'x','a','b','c','d','A')$$,
  'aplicacao_vinculada', 'incluir questão solta em aplicação vinculada');
select teste.falha($$delete from public.questoes_simulado where simulado_id = teste.id('V') and ordem = 1$$,
  'aplicacao_vinculada', 'apagar uma cópia');
select teste.falha($$insert into public.simulados_admin (nome, duracao_minutos, canonico_id)
  values ('X', 1, teste.canonico('H'))$$, 'vinculo_somente_por_rpc', 'criar vínculo por insert direto');
select teste.falha($$update public.simulados_admin set canonico_id = teste.canonico('S') where nome = 'V'$$,
  'vinculo_somente_por_rpc', 'trocar o canônico');
select teste.falha($$update public.simulados_admin set canonico_id = teste.canonico('H') where nome = 'Legado'$$,
  'vinculo_somente_por_rpc', 'vincular legado pela tela');

-- Legado continua editável como antes.
update public.questoes_simulado set comentario = 'novo' where simulado_id = teste.id('Legado') and ordem = 1;
insert into public.questoes_simulado (simulado_id, ordem, enunciado, alternativa_a, alternativa_b,
  alternativa_c, alternativa_d, correta) values (teste.id('Legado'), 11, 'x','a','b','c','d','A');
delete from public.questoes_simulado where simulado_id = teste.id('Legado') and ordem = 11;
select teste.ok((select count(*) = 10 from public.questoes_simulado where simulado_id = teste.id('Legado')),
  'legado: editar, incluir e apagar continuam permitidos');

-- Propagação sem respostas.
select public.admin_atualizar_questao_canonica(teste.qc('H', 1), '{"comentario":"c1","correta":"B"}');
select teste.ok((select count(*) = 2 and bool_and(comentario = 'c1' and correta = 'B')
  from public.questoes_simulado where questao_canonica_id = teste.qc('H', 1)),
  'comentário e gabarito propagam para as duas cópias');
select teste.falha($$select public.admin_atualizar_questao_canonica(teste.qc('H', 1), '{"numero":3}')$$,
  'campos_invalidos', 'campo fora da lista');

-- Com respostas.
reset role;
insert into public.answer_progress (correct, question_id, simulado, user_id)
  select false, q.id, q.simulado_id, '00000000-0000-0000-0000-0000000000b1'
  from public.questoes_simulado q where q.simulado_id in (teste.id('V'), teste.id('E'));
set role authenticated;

select teste.falha($$select public.admin_atualizar_questao_canonica(teste.qc('H', 2), '{"correta":"C"}')$$,
  'gabarito_travado', 'mudar gabarito com respostas');
select teste.falha($$select public.admin_atualizar_questao_canonica(teste.qc('H', 2), '{"alternativa_b":"z"}')$$,
  'gabarito_travado', 'mudar alternativa com respostas');
select public.admin_atualizar_questao_canonica(teste.qc('H', 2), '{"enunciado":"Q2 revisto"}');
select teste.ok((select bool_and(enunciado = 'Q2 revisto') from public.questoes_simulado
  where questao_canonica_id = teste.qc('H', 2)), 'enunciado ainda propaga com respostas');

reset role;
select teste.falha($$update public.questoes_canonicas set numero = 99 where id = teste.qc('H', 2)$$,
  'canonico_em_uso', 'renumerar questão com aplicação');
select teste.falha($$delete from public.questoes_canonicas where id = teste.qc('H', 2)$$,
  'canonico_em_uso', 'apagar questão com aplicação');
select teste.falha($$insert into public.questoes_canonicas (canonico_id, numero, enunciado, alternativa_a,
  alternativa_b, alternativa_c, alternativa_d, correta) values (teste.canonico('H'), 11,'x','a','b','c','d','A')$$,
  'canonico_em_uso', 'incluir questão com aplicação');
set role authenticated;

-- Anulação.
select teste.falha($$select public.admin_anular_questao_canonica(teste.qc('H', 3), 'm', array[teste.id('Legado')])$$,
  'simulado_sem_a_questao', 'anular em simulado que não aplica a questão');
select teste.falha($$select public.admin_anular_questao_canonica(teste.qc('H', 3), 'm', '{}'::uuid[])$$,
  'simulado_sem_a_questao', 'anular com lista vazia');
select public.admin_anular_questao_canonica(teste.qc('H', 3), 'só na E', array[teste.id('E')]);
reset role;
select teste.ok((select bool_and(q.anulada = (q.simulado_id = teste.id('E'))
    and ap.correct = (q.simulado_id = teste.id('E')))
  from public.questoes_simulado q join public.answer_progress ap on ap.question_id = q.id
  where q.questao_canonica_id = teste.qc('H', 3)), 'anulação só numa aplicação');
set role authenticated;
select teste.ok((select jsonb_array_length(r -> 'anuladas') = 1 and jsonb_array_length(r -> 'ja_anuladas') = 1
  from public.admin_anular_questao_canonica(teste.qc('H', 3), 'todas') r), 'anular em todas pula a já anulada');

-- Repescagem.
do $$ begin execute teste.criar('R', 'H', format(', p_simulado_pai_id => %L::uuid', teste.id('E'))); end $$;
select teste.ok((select count(*) = 10 and bool_and(q.numero_questao = 11 - c.numero)
  from public.questoes_simulado q join public.questoes_canonicas c on c.id = q.questao_canonica_id
  where q.simulado_id = teste.id('R')), 'repescagem repete a ordem do pai');
select teste.falha(teste.criar('X', 'S', format(', p_simulado_pai_id => %L::uuid', teste.id('E'))),
  'canonico_diferente_do_pai', 'repescagem com outro canônico');
select teste.falha(teste.criar('X', 'H', format(', p_simulado_pai_id => %L::uuid', teste.id('Legado'))),
  'pai_sem_canonico', 'repescagem vinculada de pai legado');

-- Listagem.
select teste.ok((select count(*) = 3 and bool_and(questoes = 10)
    and sum(anuladas) = 2 and sum(respondentes) = 2 and not bool_or(tem_resultado_tri)
  from public.admin_canonico_aplicacoes(teste.canonico('H'))), 'admin_canonico_aplicacoes');

-- Travas do Angoff e do modo.
select teste.falha($$select public.admin_atualizar_canonico(teste.canonico('H'), 'H', 2026, 'Simulado H', null, null)$$,
  'angoff_em_uso', 'remover Angoff com aplicação no modo angoff');
reset role;
insert into public.resultados_alunos_tri values ('00000000-0000-0000-0000-0000000000b1', teste.id('V'), 70);
set role authenticated;
select teste.falha($$select public.admin_atualizar_canonico(teste.canonico('H'), 'H', 2026, 'Simulado H', null, 7)$$,
  'angoff_travado', 'mudar Angoff com resultado TRI');
select public.admin_atualizar_canonico(teste.canonico('H'), 'H', 2026, 'Simulado H (rev)', null, 6);
select teste.ok((select nome_interno = 'Simulado H (rev)' and angoff_questoes = 6
  from public.simulados_canonicos where codigo = 'H'), 'metadados editáveis com o mesmo Angoff');
select teste.falha($$update public.simulados_admin set modo_tri = 'nenhum' where nome = 'V'$$,
  'modo_tri_travado', 'trocar modo com resultado TRI');
update public.simulados_admin set modo_tri = 'nenhum' where nome = 'E';
select teste.ok((select modo_tri = 'nenhum' from public.simulados_admin where nome = 'E'),
  'modo troca enquanto não há resultado');

-- Edição normal da aplicação continua.
update public.simulados_admin set nome = 'V', status = 'encerrado' where nome = 'V';

-- Exclusão.
select teste.falha($$select public.admin_excluir_canonico(teste.canonico('H'))$$,
  'canonico_em_uso', 'excluir canônico com aplicação');
reset role;
delete from public.resultados_alunos_tri;
delete from public.answer_progress;
set role authenticated;
delete from public.simulados_admin where nome in ('V', 'E', 'R', 'VS');
reset role;
select teste.ok((select count(*) = 0 from public.questoes_simulado where questao_canonica_id is not null),
  'apagar a aplicação leva as cópias junto');
set role authenticated;
select public.admin_excluir_canonico(teste.canonico('H'));
select teste.ok((select count(*) = 10 from public.questoes_canonicas), 'excluir canônico com Angoff leva as questões dele');

-- Backfill da Fase 1b: com a flag, liga um legado ao canônico sem tocar no conteúdo.
reset role;
begin;
select set_config('app.propagando_canonico', 'on', true);
update public.simulados_admin set canonico_id = teste.canonico('S'), modo_tri = 'sem_angoff' where nome = 'Legado';
update public.questoes_simulado q set questao_canonica_id = c.id
  from public.questoes_canonicas c
 where c.canonico_id = teste.canonico('S') and c.numero = q.numero_questao and q.simulado_id = teste.id('Legado');
commit;
select teste.ok((select count(*) = 10 from public.questoes_simulado where questao_canonica_id is not null),
  'backfill com a flag liga as 10 linhas');
select teste.falha($$update public.questoes_simulado set enunciado = 'z' where simulado_id = teste.id('Legado')$$,
  'questao_vinculada', 'a flag não sobrevive à transação');

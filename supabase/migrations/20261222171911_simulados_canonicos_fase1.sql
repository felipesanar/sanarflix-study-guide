-- Simulados canônicos + Angoff — Fase 1 (banco).
-- Plano: docs/plans/2026-12-04-simulados-canonicos.md
--
-- Aditiva: nenhuma linha existente é escrita. Rodar antes e depois de aplicar:
-- docs/plans/2026-12-04-simulados-canonicos-checksum-legado.sql

-- Os ALTER abaixo pegam lock exclusivo em tabelas que o aluno lê durante a prova:
-- melhor falhar e tentar de novo do que enfileirar todo mundo atrás da migration.
set local lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- 1. Tabelas do canônico
-- ---------------------------------------------------------------------------

create table public.simulados_canonicos (
  id              uuid primary key default gen_random_uuid(),
  codigo          text not null check (codigo = btrim(codigo) and codigo <> ''),
  ano             integer not null check (ano between 2024 and 2100),
  nome_interno    text not null check (btrim(nome_interno) <> ''),
  descricao       text,
  -- Nº de acertos esperado do aluno limítrofe. Nulo = canônico sem Angoff.
  angoff_questoes integer check (angoff_questoes >= 1),
  status          text not null default 'rascunho'
                  check (status in ('rascunho', 'publicado', 'arquivado')),
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (ano, codigo)
);

create table public.questoes_canonicas (
  id                uuid primary key default gen_random_uuid(),
  canonico_id       uuid not null references public.simulados_canonicos (id) on delete cascade,
  numero            integer not null check (numero >= 1),
  enunciado         text not null,
  alternativa_a     text not null,
  alternativa_b     text not null,
  alternativa_c     text not null,
  alternativa_d     text not null,
  alternativa_e     text,
  correta           text not null check (correta in ('A', 'B', 'C', 'D', 'E')),
  comentario        text,
  imagem            text,
  imagem_2          text,
  imagem_comentario text,
  grande_area       text,
  especialidade     text,
  tema              text,
  competencia       text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (canonico_id, numero)
);

-- ---------------------------------------------------------------------------
-- 2. Colunas novas no que já existe
-- ---------------------------------------------------------------------------

alter table public.simulados_admin
  add column canonico_id uuid references public.simulados_canonicos (id) on delete restrict,
  add column modo_tri text not null default 'sem_angoff'
    constraint simulados_admin_modo_tri_check check (modo_tri in ('angoff', 'sem_angoff', 'nenhum')),
  add column ordem_personalizada boolean not null default false;

create index simulados_admin_canonico_idx
  on public.simulados_admin (canonico_id) where canonico_id is not null;

alter table public.questoes_simulado
  add column questao_canonica_id uuid references public.questoes_canonicas (id) on delete restrict;

create unique index questoes_simulado_canonica_uniq
  on public.questoes_simulado (simulado_id, questao_canonica_id)
  where questao_canonica_id is not null;

create index questoes_simulado_questao_canonica_idx
  on public.questoes_simulado (questao_canonica_id)
  where questao_canonica_id is not null;

-- ---------------------------------------------------------------------------
-- 3. Gatilhos
--
-- A flag de transação app.propagando_canonico libera a escrita que vem do
-- próprio banco (criação da aplicação, propagação e o backfill da Fase 1b).
-- ---------------------------------------------------------------------------

create trigger trg_normalize_grande_area
  before insert or update of grande_area on public.questoes_canonicas
  for each row execute function public.tg_normalize_questoes_grande_area();

create trigger trigger_update_canonicos_updated_at
  before update on public.simulados_canonicos
  for each row execute function public.update_simulados_updated_at();

create trigger trigger_update_questoes_canonicas_updated_at
  before update on public.questoes_canonicas
  for each row execute function public.update_simulados_updated_at();

-- 3.1 Angoff do canônico
create function public.tg_validar_angoff_canonico()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_questoes integer;
begin
  if tg_op = 'UPDATE' then
    if new.angoff_questoes is not distinct from old.angoff_questoes then
      return new;
    end if;
    if exists (
      select 1 from public.simulados_admin s
      join public.resultados_alunos_tri r on r.simulado_id = s.id
      where s.canonico_id = new.id
    ) then
      raise exception 'angoff_travado: já há resultado TRI em aplicação deste canônico';
    end if;
    if new.angoff_questoes is null and exists (
      select 1 from public.simulados_admin s
      where s.canonico_id = new.id and s.modo_tri = 'angoff'
    ) then
      raise exception 'angoff_em_uso: há aplicação deste canônico com TRI no modo Angoff';
    end if;
  end if;

  if new.angoff_questoes is not null then
    select count(*) into v_questoes from public.questoes_canonicas q where q.canonico_id = new.id;
    if new.angoff_questoes > v_questoes then
      raise exception 'angoff_invalido: % acertos esperados para % questões',
        new.angoff_questoes, v_questoes;
    end if;
  end if;
  return new;
end $$;

create trigger trg_validar_angoff_canonico
  before insert or update of angoff_questoes on public.simulados_canonicos
  for each row execute function public.tg_validar_angoff_canonico();

-- 3.2 Questão canônica: o que não pode mudar depois que o canônico está em uso
create function public.tg_proteger_questao_canonica()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_canonico uuid;
begin
  if tg_op = 'INSERT' then v_canonico := new.canonico_id; else v_canonico := old.canonico_id; end if;
  -- Serializa com a criação de aplicação, que trava o canônico FOR UPDATE: sem isto,
  -- uma edição simultânea não alcançaria as cópias que ainda não foram commitadas.
  perform 1 from public.simulados_canonicos c where c.id = v_canonico for share;

  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.canonico_id <> old.canonico_id then
      raise exception 'questao_canonica_fixa: a questão não muda de canônico nem de id';
    end if;
    if new.numero <> old.numero and exists (
      select 1 from public.simulados_admin s where s.canonico_id = old.canonico_id
    ) then
      raise exception 'canonico_em_uso: o número da questão não muda depois de haver aplicação';
    end if;
    -- answer_progress.correct já gravado não é recorrigido.
    if (new.correta, new.alternativa_a, new.alternativa_b, new.alternativa_c,
        new.alternativa_d, new.alternativa_e)
       is distinct from
       (old.correta, old.alternativa_a, old.alternativa_b, old.alternativa_c,
        old.alternativa_d, old.alternativa_e)
       and exists (
         select 1 from public.questoes_simulado q
         join public.answer_progress ap on ap.simulado = q.simulado_id
         where q.questao_canonica_id = old.id
       ) then
      raise exception 'gabarito_travado: há respostas em aplicação desta questão';
    end if;
    return new;
  end if;

  if exists (select 1 from public.simulados_admin s where s.canonico_id = v_canonico) then
    raise exception 'canonico_em_uso: não se inclui nem se apaga questão de canônico com aplicação';
  end if;

  if tg_op = 'DELETE' then
    -- Na cascata (canônico apagado) a linha do pai já não existe e isto não dispara.
    if exists (
      select 1 from public.simulados_canonicos c
      where c.id = v_canonico
        and c.angoff_questoes >=
            (select count(*) from public.questoes_canonicas q where q.canonico_id = v_canonico)
    ) then
      raise exception 'angoff_invalido: o Angoff ficaria maior que o número de questões';
    end if;
    return old;
  end if;
  return new;
end $$;

create trigger trg_proteger_questao_canonica
  before insert or update or delete on public.questoes_canonicas
  for each row execute function public.tg_proteger_questao_canonica();

-- 3.3 Propagação para as cópias
create function public.tg_propagar_questao_canonica()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_anterior text := coalesce(current_setting('app.propagando_canonico', true), '');
begin
  perform set_config('app.propagando_canonico', 'on', true);
  update public.questoes_simulado set
    enunciado         = new.enunciado,
    alternativa_a     = new.alternativa_a,
    alternativa_b     = new.alternativa_b,
    alternativa_c     = new.alternativa_c,
    alternativa_d     = new.alternativa_d,
    alternativa_e     = new.alternativa_e,
    correta           = new.correta,
    comentario        = new.comentario,
    imagem            = new.imagem,
    imagem_2          = new.imagem_2,
    imagem_comentario = new.imagem_comentario,
    grande_area       = new.grande_area,
    especialidade     = new.especialidade,
    tema              = new.tema,
    competencia       = new.competencia
  where questao_canonica_id = new.id;
  perform set_config('app.propagando_canonico', v_anterior, true);
  return null;
end $$;

create trigger trg_propagar_questao_canonica
  after update on public.questoes_canonicas
  for each row
  when (
    (old.enunciado, old.alternativa_a, old.alternativa_b, old.alternativa_c, old.alternativa_d,
     old.alternativa_e, old.correta, old.comentario, old.imagem, old.imagem_2,
     old.imagem_comentario, old.grande_area, old.especialidade, old.tema, old.competencia)
    is distinct from
    (new.enunciado, new.alternativa_a, new.alternativa_b, new.alternativa_c, new.alternativa_d,
     new.alternativa_e, new.correta, new.comentario, new.imagem, new.imagem_2,
     new.imagem_comentario, new.grande_area, new.especialidade, new.tema, new.competencia)
  )
  execute function public.tg_propagar_questao_canonica();

-- 3.4 Cópias: só a anulação muda direto. Linhas sem ponteiro (legado e avulso) não mudam de regra.
create function public.tg_proteger_questao_instanciada()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('app.propagando_canonico', true), '') = 'on' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.questao_canonica_id is not null or exists (
      select 1 from public.simulados_admin s
      where s.id = new.simulado_id and s.canonico_id is not null
    ) then
      raise exception 'aplicacao_vinculada: as questões vêm do simulado canônico';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.questao_canonica_id is null and new.questao_canonica_id is null then
      if new.simulado_id <> old.simulado_id and exists (
        select 1 from public.simulados_admin s
        where s.id = new.simulado_id and s.canonico_id is not null
      ) then
        raise exception 'aplicacao_vinculada: as questões vêm do simulado canônico';
      end if;
      return new;
    end if;
    if (to_jsonb(new) - 'anulada' - 'updated_at') is distinct from
       (to_jsonb(old) - 'anulada' - 'updated_at') then
      raise exception 'questao_vinculada: edite a questão no simulado canônico';
    end if;
    return new;
  end if;

  -- DELETE. Apagar a aplicação inteira (cascata) passa: o simulado já não existe.
  if exists (
    select 1 from public.simulados_admin s
    where s.id = old.simulado_id
      and (s.canonico_id is not null or old.questao_canonica_id is not null)
  ) then
    raise exception 'aplicacao_vinculada: não se apaga questão de aplicação vinculada';
  end if;
  return old;
end $$;

create trigger trg_proteger_questao_instanciada
  before insert or update or delete on public.questoes_simulado
  for each row execute function public.tg_proteger_questao_instanciada();

-- 3.5 Aplicação: vínculo e modo de TRI
create function public.tg_validar_simulado_canonico()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_interno boolean := coalesce(current_setting('app.propagando_canonico', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    if new.canonico_id is not null and not v_interno then
      raise exception 'vinculo_somente_por_rpc: use admin_criar_simulado_vinculado';
    end if;
  else
    if new.canonico_id is distinct from old.canonico_id then
      if not v_interno then
        raise exception 'vinculo_somente_por_rpc: o canônico de um simulado não se troca';
      end if;
      if exists (
        select 1 from public.questoes_simulado q
        where q.simulado_id = new.id and q.questao_canonica_id is not null
      ) then
        raise exception 'canonico_travado: o simulado já tem questões ligadas';
      end if;
    end if;
    if new.modo_tri is distinct from old.modo_tri and exists (
      select 1 from public.resultados_alunos_tri r where r.simulado_id = new.id
    ) then
      raise exception 'modo_tri_travado: o simulado já tem resultado TRI';
    end if;
  end if;

  if new.modo_tri = 'angoff' and not exists (
    select 1 from public.simulados_canonicos c
    where c.id = new.canonico_id and c.angoff_questoes is not null
  ) then
    raise exception 'modo_tri_invalido: o modo angoff exige canônico com Angoff';
  end if;
  return new;
end $$;

create trigger trg_validar_simulado_canonico
  before insert or update of canonico_id, modo_tri on public.simulados_admin
  for each row execute function public.tg_validar_simulado_canonico();

-- ---------------------------------------------------------------------------
-- 4. RPCs do admin
-- ---------------------------------------------------------------------------

create function public.admin_criar_canonico(
  p_codigo          text,
  p_ano             integer,
  p_nome_interno    text,
  p_questoes        jsonb,
  p_descricao       text default null,
  p_angoff_questoes integer default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_n  integer;
  v_ok boolean;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin role required';
  end if;
  if p_questoes is null or jsonb_typeof(p_questoes) <> 'array' or jsonb_array_length(p_questoes) = 0 then
    raise exception 'questoes_obrigatorias: envie ao menos uma questão';
  end if;

  v_n := jsonb_array_length(p_questoes);
  select count(distinct r.numero) = v_n and min(r.numero) = 1 and max(r.numero) = v_n
    into v_ok
    from jsonb_to_recordset(p_questoes) as r(numero integer);
  if v_ok is not true then
    raise exception 'numeracao_invalida: as questões precisam ser numeradas de 1 a %', v_n;
  end if;

  insert into public.simulados_canonicos (codigo, ano, nome_interno, descricao, created_by)
  values (btrim(p_codigo), p_ano, btrim(p_nome_interno), p_descricao, auth.uid())
  returning id into v_id;

  insert into public.questoes_canonicas (
    canonico_id, numero, enunciado, alternativa_a, alternativa_b, alternativa_c, alternativa_d,
    alternativa_e, correta, comentario, imagem, imagem_2, imagem_comentario, grande_area,
    especialidade, tema, competencia)
  select v_id, r.numero, r.enunciado, r.alternativa_a, r.alternativa_b, r.alternativa_c,
    r.alternativa_d, r.alternativa_e, r.correta, r.comentario, r.imagem, r.imagem_2,
    r.imagem_comentario, r.grande_area, r.especialidade, r.tema, r.competencia
  from jsonb_to_recordset(p_questoes) as r(
    numero integer, enunciado text, alternativa_a text, alternativa_b text, alternativa_c text,
    alternativa_d text, alternativa_e text, correta text, comentario text, imagem text,
    imagem_2 text, imagem_comentario text, grande_area text, especialidade text, tema text,
    competencia text);

  if p_angoff_questoes is not null then
    update public.simulados_canonicos set angoff_questoes = p_angoff_questoes where id = v_id;
  end if;

  insert into public.admin_audit_log (admin_id, action, metadata)
  values (auth.uid(), 'criar_canonico', jsonb_build_object(
    'canonico_id', v_id, 'codigo', btrim(p_codigo), 'ano', p_ano,
    'questoes', v_n, 'angoff_questoes', p_angoff_questoes));
  return v_id;
end $$;

-- Substitui os metadados inteiros: campo omitido no formulário vai como está hoje.
create function public.admin_atualizar_canonico(
  p_canonico_id     uuid,
  p_codigo          text,
  p_ano             integer,
  p_nome_interno    text,
  p_descricao       text,
  p_angoff_questoes integer
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_antes public.simulados_canonicos;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin role required';
  end if;
  select * into v_antes from public.simulados_canonicos c where c.id = p_canonico_id for update;
  if not found then
    raise exception 'canonico_nao_encontrado';
  end if;

  update public.simulados_canonicos set
    codigo = btrim(p_codigo), ano = p_ano, nome_interno = btrim(p_nome_interno),
    descricao = p_descricao, angoff_questoes = p_angoff_questoes
  where id = p_canonico_id;

  insert into public.admin_audit_log (admin_id, action, metadata)
  values (auth.uid(), 'editar_canonico', jsonb_build_object(
    'canonico_id', p_canonico_id, 'antes', to_jsonb(v_antes),
    'depois', jsonb_build_object('codigo', btrim(p_codigo), 'ano', p_ano,
      'nome_interno', btrim(p_nome_interno), 'descricao', p_descricao,
      'angoff_questoes', p_angoff_questoes)));
end $$;

create function public.admin_definir_status_canonico(p_canonico_id uuid, p_status text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_antes text;
  v_ok    boolean;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin role required';
  end if;
  select c.status into v_antes from public.simulados_canonicos c where c.id = p_canonico_id for update;
  if not found then
    raise exception 'canonico_nao_encontrado';
  end if;

  if p_status = 'publicado' then
    select count(*) > 0 and min(q.numero) = 1 and max(q.numero) = count(*) into v_ok
      from public.questoes_canonicas q where q.canonico_id = p_canonico_id;
    if v_ok is not true then
      raise exception 'numeracao_invalida: publicar exige questões numeradas de 1 a N';
    end if;
  end if;

  update public.simulados_canonicos set status = p_status where id = p_canonico_id;

  insert into public.admin_audit_log (admin_id, action, metadata)
  values (auth.uid(), 'status_canonico', jsonb_build_object(
    'canonico_id', p_canonico_id, 'antes', v_antes, 'depois', p_status));
end $$;

-- p_campos traz só o que muda, ex.: {"comentario": "..."}.
create function public.admin_atualizar_questao_canonica(p_questao_canonica_id uuid, p_campos jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_antes public.questoes_canonicas;
  v_novo  public.questoes_canonicas;
  v_fora  text;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin role required';
  end if;
  if p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'campos_invalidos: envie um objeto com os campos alterados';
  end if;
  select string_agg(k, ', ') into v_fora
    from jsonb_object_keys(p_campos) as k
   where k <> all (array['enunciado', 'alternativa_a', 'alternativa_b', 'alternativa_c',
     'alternativa_d', 'alternativa_e', 'correta', 'comentario', 'imagem', 'imagem_2',
     'imagem_comentario', 'grande_area', 'especialidade', 'tema', 'competencia']);
  if v_fora is not null then
    raise exception 'campos_invalidos: %', v_fora;
  end if;

  -- NO KEY: não conflita com o lock de FK de quem está criando uma aplicação (evita deadlock).
  select * into v_antes from public.questoes_canonicas q
   where q.id = p_questao_canonica_id for no key update;
  if not found then
    raise exception 'questao_canonica_nao_encontrada';
  end if;
  v_novo := jsonb_populate_record(v_antes, p_campos);

  update public.questoes_canonicas set
    enunciado = v_novo.enunciado, alternativa_a = v_novo.alternativa_a,
    alternativa_b = v_novo.alternativa_b, alternativa_c = v_novo.alternativa_c,
    alternativa_d = v_novo.alternativa_d, alternativa_e = v_novo.alternativa_e,
    correta = v_novo.correta, comentario = v_novo.comentario, imagem = v_novo.imagem,
    imagem_2 = v_novo.imagem_2, imagem_comentario = v_novo.imagem_comentario,
    grande_area = v_novo.grande_area, especialidade = v_novo.especialidade,
    tema = v_novo.tema, competencia = v_novo.competencia
  where id = p_questao_canonica_id;

  insert into public.admin_audit_log (admin_id, action, metadata)
  values (auth.uid(), 'editar_questao_canonica', jsonb_build_object(
    'questao_canonica_id', p_questao_canonica_id, 'canonico_id', v_antes.canonico_id,
    'numero', v_antes.numero, 'depois', p_campos,
    'antes', (select jsonb_object_agg(k, to_jsonb(v_antes) -> k) from jsonb_object_keys(p_campos) as k)));
end $$;

create function public.admin_excluir_canonico(p_canonico_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_antes public.simulados_canonicos;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin role required';
  end if;
  select * into v_antes from public.simulados_canonicos c where c.id = p_canonico_id for update;
  if not found then
    raise exception 'canonico_nao_encontrado';
  end if;
  if exists (select 1 from public.simulados_admin s where s.canonico_id = p_canonico_id) then
    raise exception 'canonico_em_uso: há aplicação deste canônico; arquive em vez de excluir';
  end if;

  delete from public.simulados_canonicos where id = p_canonico_id;

  insert into public.admin_audit_log (admin_id, action, metadata)
  values (auth.uid(), 'excluir_canonico', to_jsonb(v_antes));
end $$;

create function public.admin_canonico_aplicacoes(p_canonico_id uuid)
returns table (
  simulado_id         uuid,
  nome                text,
  ies_ids             uuid[],
  status              text,
  modo_tri            text,
  ordem_personalizada boolean,
  data_realizacao     timestamptz,
  simulado_pai_id     uuid,
  questoes            bigint,
  anuladas            bigint,
  respondentes        bigint,
  tem_resultado_tri   boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin role required';
  end if;
  return query
  select s.id, s.nome, s.ies_ids, s.status, s.modo_tri, s.ordem_personalizada,
    s.data_realizacao, s.simulado_pai_id,
    (select count(*) from public.questoes_simulado q where q.simulado_id = s.id),
    (select count(*) from public.questoes_simulado q where q.simulado_id = s.id and q.anulada),
    (select count(distinct ap.user_id) from public.answer_progress ap where ap.simulado = s.id),
    exists (select 1 from public.resultados_alunos_tri r where r.simulado_id = s.id)
  from public.simulados_admin s
  where s.canonico_id = p_canonico_id
  order by s.created_at;
end $$;

-- Cria a aplicação e as cópias das questões numa transação só.
-- p_mapa (ordem própria): [{"numero_aplicacao": 1, "numero_canonico": 37}, ...]
create function public.admin_criar_simulado_vinculado(
  p_nome                      text,
  p_duracao_minutos           integer,
  p_status                    text,
  p_ies_ids                   uuid[],
  p_canonico_id               uuid        default null,
  p_descricao                 text        default null,
  p_data_liberacao            timestamptz default null,
  p_data_encerramento         timestamptz default null,
  p_liberacao_desempenho      text        default 'imediato',
  p_data_liberacao_desempenho timestamptz default null,
  p_modalidade                text        default null,
  p_data_realizacao           timestamptz default null,
  p_type                      text        default 'simulado_enamed',
  p_modo_tri                  text        default null,
  p_mapa                      jsonb       default null,
  p_simulado_pai_id           uuid        default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_canonico_id   uuid := p_canonico_id;
  v_canonico      public.simulados_canonicos;
  v_pai           public.simulados_admin;
  v_mapa          jsonb := p_mapa;
  v_nome          text := btrim(coalesce(p_nome, ''));
  v_modalidade    text := nullif(btrim(coalesce(p_modalidade, '')), '');
  v_modo          text;
  v_n             integer;
  v_min           integer;
  v_max           integer;
  v_ok            boolean;
  v_personalizada boolean := false;
  v_id            uuid;
  v_anterior      text := coalesce(current_setting('app.propagando_canonico', true), '');
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin role required';
  end if;
  if v_nome = '' then
    raise exception 'nome é obrigatório';
  end if;
  if p_duracao_minutos is null or p_duracao_minutos <= 0 then
    raise exception 'duracao_minutos deve ser maior que zero';
  end if;
  if p_status is null or p_status not in ('aguardando', 'ativo', 'encerrado') then
    raise exception 'status inválido: %', p_status;
  end if;
  if p_liberacao_desempenho is null
     or p_liberacao_desempenho not in ('imediato', 'agendado', 'ao_encerrar') then
    raise exception 'liberacao_desempenho inválido: %', p_liberacao_desempenho;
  end if;
  if coalesce(cardinality(p_ies_ids), 0) = 0 then
    raise exception 'ies_ids não pode ser vazio';
  end if;
  if v_modalidade is not null and v_modalidade not in ('online', 'presencial') then
    raise exception 'modalidade inválida: %', v_modalidade;
  end if;
  if v_modalidade = 'presencial' and p_data_realizacao is null then
    raise exception 'simulado presencial exige data_realizacao';
  end if;
  if p_type is null or p_type not in ('simulado_enamed', 'trilha') then
    raise exception 'Tipo inválido: %', p_type;
  end if;

  -- Repescagem: herda o canônico do pai.
  if p_simulado_pai_id is not null then
    select * into v_pai from public.simulados_admin s where s.id = p_simulado_pai_id;
    if not found or v_pai.simulado_pai_id is not null then
      raise exception 'pai_invalido: o pai precisa existir e não ser ele mesmo uma repescagem';
    end if;
    if v_pai.canonico_id is null then
      raise exception 'pai_sem_canonico: repescagem de simulado sem canônico segue o fluxo avulso';
    end if;
    if v_canonico_id is not null and v_canonico_id <> v_pai.canonico_id then
      raise exception 'canonico_diferente_do_pai';
    end if;
    v_canonico_id := v_pai.canonico_id;
  end if;

  select * into v_canonico from public.simulados_canonicos c where c.id = v_canonico_id for update;
  if not found then
    raise exception 'canonico_nao_encontrado';
  end if;
  if v_canonico.status <> 'publicado' then
    raise exception 'canonico_nao_publicado';
  end if;

  select count(*), min(q.numero), max(q.numero) into v_n, v_min, v_max
    from public.questoes_canonicas q where q.canonico_id = v_canonico_id;
  if v_n = 0 or v_min <> 1 or v_max <> v_n then
    raise exception 'numeracao_invalida: o canônico precisa de questões numeradas de 1 a N';
  end if;

  -- Repescagem sem mapa repete a ordem do pai: as duas são agregadas juntas.
  if v_mapa is null and p_simulado_pai_id is not null then
    select jsonb_agg(jsonb_build_object('numero_aplicacao', q.numero_questao, 'numero_canonico', c.numero))
      into v_mapa
      from public.questoes_simulado q
      join public.questoes_canonicas c on c.id = q.questao_canonica_id
     where q.simulado_id = p_simulado_pai_id;
  end if;

  if v_mapa is not null then
    if jsonb_typeof(v_mapa) <> 'array' then
      raise exception 'mapa_invalido: esperado uma lista';
    end if;
    select count(*) = v_n
       and count(distinct m.numero_aplicacao) = v_n
       and count(distinct m.numero_canonico) = v_n
       and bool_and(m.numero_aplicacao between 1 and v_n and m.numero_canonico between 1 and v_n),
       bool_or(m.numero_aplicacao <> m.numero_canonico)
      into v_ok, v_personalizada
      from jsonb_to_recordset(v_mapa) as m(numero_aplicacao integer, numero_canonico integer);
    if v_ok is not true then
      raise exception 'mapa_invalido: cada uma das % questões precisa aparecer uma vez de cada lado', v_n;
    end if;
  end if;

  v_modo := coalesce(p_modo_tri,
    case when v_canonico.angoff_questoes is null then 'sem_angoff' else 'angoff' end);

  perform set_config('app.propagando_canonico', 'on', true);

  insert into public.simulados_admin (
    nome, descricao, data_liberacao, data_encerramento, duracao_minutos, status, ies_ids,
    liberacao_desempenho, data_liberacao_desempenho, modalidade, data_realizacao,
    data_agendada_original, type, created_by, simulado_pai_id, canonico_id, modo_tri,
    ordem_personalizada)
  values (
    v_nome, p_descricao, p_data_liberacao, p_data_encerramento, p_duracao_minutos, p_status,
    p_ies_ids, p_liberacao_desempenho, p_data_liberacao_desempenho, v_modalidade,
    p_data_realizacao, p_data_realizacao, p_type, auth.uid(), p_simulado_pai_id,
    v_canonico_id, v_modo, v_personalizada)
  returning id into v_id;

  insert into public.questoes_simulado (
    simulado_id, ordem, numero_questao, enunciado, alternativa_a, alternativa_b, alternativa_c,
    alternativa_d, alternativa_e, correta, comentario, imagem, imagem_2, imagem_comentario,
    grande_area, especialidade, tema, competencia, questao_canonica_id)
  select v_id, coalesce(m.numero_aplicacao, c.numero), coalesce(m.numero_aplicacao, c.numero),
    c.enunciado, c.alternativa_a, c.alternativa_b, c.alternativa_c, c.alternativa_d,
    c.alternativa_e, c.correta, c.comentario, c.imagem, c.imagem_2, c.imagem_comentario,
    c.grande_area, c.especialidade, c.tema, c.competencia, c.id
  from public.questoes_canonicas c
  left join jsonb_to_recordset(coalesce(v_mapa, '[]'::jsonb))
    as m(numero_aplicacao integer, numero_canonico integer) on m.numero_canonico = c.numero
  where c.canonico_id = v_canonico_id;

  perform set_config('app.propagando_canonico', v_anterior, true);

  insert into public.admin_audit_log (admin_id, action, metadata)
  values (auth.uid(), 'criar_simulado_vinculado', jsonb_build_object(
    'simulado_id', v_id, 'nome', v_nome, 'canonico_id', v_canonico_id, 'modo_tri', v_modo,
    'ordem_personalizada', v_personalizada, 'simulado_pai_id', p_simulado_pai_id, 'questoes', v_n));
  return v_id;
end $$;

-- p_simulado_ids nulo = todas as aplicações que existem hoje.
create function public.admin_anular_questao_canonica(
  p_questao_canonica_id uuid,
  p_motivo              text   default null,
  p_simulado_ids        uuid[] default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r          record;
  v_anuladas jsonb := '[]'::jsonb;
  v_ja       jsonb := '[]'::jsonb;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin role required';
  end if;
  if not exists (select 1 from public.questoes_canonicas q where q.id = p_questao_canonica_id) then
    raise exception 'questao_canonica_nao_encontrada';
  end if;
  if p_simulado_ids is not null and (
    cardinality(p_simulado_ids) = 0 or exists (
      select 1 from unnest(p_simulado_ids) as x(id)
      where not exists (
        select 1 from public.questoes_simulado q
        where q.questao_canonica_id = p_questao_canonica_id and q.simulado_id = x.id)
    )
  ) then
    raise exception 'simulado_sem_a_questao: há simulado na lista que não aplica esta questão';
  end if;

  for r in
    select q.id, q.simulado_id, q.anulada from public.questoes_simulado q
    where q.questao_canonica_id = p_questao_canonica_id
      and (p_simulado_ids is null or q.simulado_id = any (p_simulado_ids))
    order by q.simulado_id
  loop
    if r.anulada then
      v_ja := v_ja || to_jsonb(r.simulado_id);
    else
      v_anuladas := v_anuladas || public.admin_anular_questao(r.id, p_motivo);
    end if;
  end loop;

  return jsonb_build_object('anuladas', v_anuladas, 'ja_anuladas', v_ja);
end $$;

-- ---------------------------------------------------------------------------
-- 5. RLS e privilégios
--
-- O default ACL do projeto dá tudo para anon/authenticated em objeto novo, então
-- revogar de `public` sozinho não restringe nada.
-- ---------------------------------------------------------------------------

alter table public.simulados_canonicos enable row level security;
alter table public.questoes_canonicas enable row level security;

revoke all on table public.simulados_canonicos, public.questoes_canonicas
  from public, anon, authenticated;
-- Leitura direta para as telas do admin; toda escrita passa pelas RPCs.
grant select on table public.simulados_canonicos, public.questoes_canonicas to authenticated;

create policy "Admins leem simulados canonicos" on public.simulados_canonicos
  for select to authenticated
  using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins leem questoes canonicas" on public.questoes_canonicas
  for select to authenticated
  using (public.has_role((select auth.uid()), 'admin'::public.app_role));

revoke all on function
  public.tg_validar_angoff_canonico(),
  public.tg_proteger_questao_canonica(),
  public.tg_propagar_questao_canonica(),
  public.tg_proteger_questao_instanciada(),
  public.tg_validar_simulado_canonico()
from public, anon, authenticated;

revoke all on function
  public.admin_criar_canonico(text, integer, text, jsonb, text, integer),
  public.admin_atualizar_canonico(uuid, text, integer, text, text, integer),
  public.admin_definir_status_canonico(uuid, text),
  public.admin_atualizar_questao_canonica(uuid, jsonb),
  public.admin_excluir_canonico(uuid),
  public.admin_canonico_aplicacoes(uuid),
  public.admin_criar_simulado_vinculado(text, integer, text, uuid[], uuid, text, timestamptz,
    timestamptz, text, timestamptz, text, timestamptz, text, text, jsonb, uuid),
  public.admin_anular_questao_canonica(uuid, text, uuid[])
from public, anon, authenticated;

grant execute on function
  public.admin_criar_canonico(text, integer, text, jsonb, text, integer),
  public.admin_atualizar_canonico(uuid, text, integer, text, text, integer),
  public.admin_definir_status_canonico(uuid, text),
  public.admin_atualizar_questao_canonica(uuid, jsonb),
  public.admin_excluir_canonico(uuid),
  public.admin_canonico_aplicacoes(uuid),
  public.admin_criar_simulado_vinculado(text, integer, text, uuid[], uuid, text, timestamptz,
    timestamptz, text, timestamptz, text, timestamptz, text, text, jsonb, uuid),
  public.admin_anular_questao_canonica(uuid, text, uuid[])
to authenticated, service_role;

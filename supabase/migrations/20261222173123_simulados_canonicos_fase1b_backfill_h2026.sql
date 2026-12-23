-- Simulados canônicos — Fase 1b: canônico H/2026 e vínculo da família do 2º Simulado UVA.
-- Plano: docs/plans/2026-12-04-simulados-canonicos.md
--
-- Única exceção à regra "legado não muda", e só por ponteiro: escreve canonico_id e modo_tri
-- em 3 simulados e questao_canonica_id em 300 questões. Os gatilhos existentes também mexem
-- no updated_at dessas linhas. Qualquer pré-condição que falhe aborta tudo.
--
-- Rodar antes e depois de aplicar:
-- docs/plans/2026-12-04-simulados-canonicos-checksum-legado.sql

set local lock_timeout = '5s';

do $$
declare
  c_uva    constant uuid := '7d635b95-b20f-4b7e-a448-e02cccdfa3ea'; -- 2º Simulado UVA
  c_uscs   constant uuid := '8dcfec79-d71d-447e-929e-570019e9b99f'; -- 8º simulado USCS
  c_funepe constant uuid := '8a64e106-329d-4166-b3c8-ee92c02e9f15'; -- Simulado FUNEPE
  v_familia  uuid[] := array[c_uva, c_uscs, c_funepe];
  v_canonico uuid;
  v_n        integer;
begin
  -- Banco sem a família (ambiente novo, branch de preview): não há o que migrar.
  if not exists (select 1 from public.simulados_admin s where s.id = any (v_familia)) then
    raise notice 'fase1b: família do 2º UVA ausente neste banco, nada a fazer';
    return;
  end if;

  select count(*) into v_n from public.simulados_admin s
   where s.id = any (v_familia) and s.canonico_id is null;
  if v_n <> 3 then
    raise exception 'fase1b: esperados 3 simulados sem canônico, há %', v_n;
  end if;

  -- Ninguém anula nem edita entre a conferência e o vínculo. NO KEY UPDATE não
  -- bloqueia quem está respondendo (o FK de answer_progress usa KEY SHARE).
  perform 1 from public.questoes_simulado q where q.simulado_id = any (v_familia) for no key update;

  if exists (select 1 from public.resultados_alunos_tri r where r.simulado_id = any (v_familia))
     or exists (select 1 from public.resultados_ies_tri r where r.simulado_id = any (v_familia)) then
    raise exception 'fase1b: a família já tem resultado TRI';
  end if;

  select count(*) into v_n from (
    select q.simulado_id from public.questoes_simulado q
     where q.simulado_id = any (v_familia)
     group by q.simulado_id
    having count(*) = 100 and count(distinct q.numero_questao) = 100
       and min(q.numero_questao) = 1 and max(q.numero_questao) = 100
       and not bool_or(q.anulada) and count(q.questao_canonica_id) = 0
  ) ok;
  if v_n <> 3 then
    raise exception 'fase1b: cada simulado precisa de 100 questões (1 a 100), sem anulação; % de 3 conferem', v_n;
  end if;

  -- Tudo menos a URL da imagem precisa ser igual nas três cópias.
  select count(*) into v_n from (
    select q.numero_questao from public.questoes_simulado q
     where q.simulado_id = any (v_familia)
     group by q.numero_questao
    having count(distinct row(
      q.enunciado, q.alternativa_a, q.alternativa_b, q.alternativa_c, q.alternativa_d,
      q.alternativa_e, q.correta, q.comentario, q.grande_area, q.especialidade, q.tema,
      q.competencia, q.imagem is null, q.imagem_2 is null, q.imagem_comentario is null)::text) <> 1
  ) divergentes;
  if v_n <> 0 then
    raise exception 'fase1b: % questões divergem entre as cópias', v_n;
  end if;

  insert into public.simulados_canonicos (codigo, ano, nome_interno)
  values ('H', 2026, 'Simulado H 2026')
  returning id into v_canonico;

  -- Antes do vínculo: depois dele o gatilho barra a inclusão de questão.
  -- As imagens apontam para os arquivos do 2º UVA; nenhum arquivo é movido.
  insert into public.questoes_canonicas (
    canonico_id, numero, enunciado, alternativa_a, alternativa_b, alternativa_c, alternativa_d,
    alternativa_e, correta, comentario, imagem, imagem_2, imagem_comentario, grande_area,
    especialidade, tema, competencia)
  select v_canonico, q.numero_questao, q.enunciado, q.alternativa_a, q.alternativa_b,
    q.alternativa_c, q.alternativa_d, q.alternativa_e, q.correta, q.comentario, q.imagem,
    q.imagem_2, q.imagem_comentario, q.grande_area, q.especialidade, q.tema, q.competencia
  from public.questoes_simulado q
  where q.simulado_id = c_uva;

  update public.simulados_canonicos
     set angoff_questoes = 65, status = 'publicado'
   where id = v_canonico;

  perform set_config('app.propagando_canonico', 'on', true);

  update public.simulados_admin
     set canonico_id = v_canonico, modo_tri = 'angoff'
   where id = any (v_familia);

  update public.questoes_simulado q
     set questao_canonica_id = c.id
    from public.questoes_canonicas c
   where c.canonico_id = v_canonico
     and c.numero = q.numero_questao
     and c.enunciado = q.enunciado
     and q.simulado_id = any (v_familia);
  get diagnostics v_n = row_count;

  perform set_config('app.propagando_canonico', '', true);

  if v_n <> 300 then
    raise exception 'fase1b: esperadas 300 questões ligadas, foram %', v_n;
  end if;

  -- Se o canônico diferisse de alguma cópia, a primeira propagação mudaria o conteúdo dela.
  select count(*) into v_n
    from public.questoes_simulado q
    join public.questoes_canonicas c on c.id = q.questao_canonica_id
   where c.canonico_id = v_canonico
     and (q.enunciado, q.alternativa_a, q.alternativa_b, q.alternativa_c, q.alternativa_d,
          q.alternativa_e, q.correta, q.comentario, q.grande_area, q.especialidade, q.tema,
          q.competencia)
         is distinct from
         (c.enunciado, c.alternativa_a, c.alternativa_b, c.alternativa_c, c.alternativa_d,
          c.alternativa_e, c.correta, c.comentario, c.grande_area, c.especialidade, c.tema,
          c.competencia);
  if v_n <> 0 then
    raise exception 'fase1b: % cópias ficariam diferentes do canônico', v_n;
  end if;
end $$;

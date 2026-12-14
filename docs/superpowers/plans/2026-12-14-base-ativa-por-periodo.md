# Base ativa por período no Engajamento do gestor

## Contexto
As IES pagam por mês pelo número de alunos ativos e consultam esse número no card **"Base ativa"** (Gestor → Engajamento → Visão geral).

Hoje o card conta só a base **de hoje**, porque `eng_base_ativa` lê `dim_aluno_b2b.status_atual='ativo'`, sem data. Por isso, ao filtrar por outubro/26, a IES continua vendo a base atual.

**Objetivo (DoD):** ao filtrar um período, o card mostra a base daquele período.

**Decisões do João (14/12):**
- **Definição: foto do último dia do período.** Conta quem tinha acesso vigente no último dia do período.
  - FAI em nov/26 = 90.
  - Com período terminando hoje (ex.: "Últimos 6 meses"), o número não muda.
- **Escopo: só o card.** O resto da tela continua usando a base de hoje como população (D17): o "X de Y" de Alunos engajados, o % por mês, o hábito, "Quem não voltou" e o comparativo por semestre.
  - Esta é a primeira mudança autorizada em uma RPC do Engajamento depois do D17.

## Resposta à investigação: o back-end já tem o necessário
- **`b2b_question_access_intervals`:** janelas de acesso por aluno, carregadas pelo Lake.
  - 15.116 intervalos de 12.492 alunos, desde 08/2022.
  - 2.303 alunos têm renovações. Há 437 pares de intervalos sobrepostos, então a contagem usa `distinct`.
  - O início de 12.484 intervalos bate com `dim_aluno_b2b.vigencia_inicio`.
  - "Ativo" no Lake é exatamente "estar dentro da vigência": 7.103 ativos, todos dentro dela, e 0 inativos dentro dela.
  - **Hoje, intervalos e `eng_base_ativa` dão a mesma base: 7.103 alunos, 0 divergências nas 21 IES.**
- **`dim_aluno_b2b_snapshot`:** foto diária completa desde 01/10/2026. Faltam 02, 03 e 04/10. Guarda o perfil, o semestre e a IES **na data**, e também os 18 alunos que saíram do Lake depois de 01/10.
- **Intervalos vs snapshot** em 6 datas de out a dez: a diferença máxima é de 23 alunos em 7.315 (0,3%).
  - Nenhum caso vem da janela de acesso.
  - Os 23 vêm de atributos de hoje aplicados ao passado: o perfil mudou (15), o aluno saiu do Lake (7) ou o semestre saiu da faixa de 1 a 12 (1).
- **Limitação:** antes de 01/10/2026 só existem os intervalos, com perfil, semestre e IES de hoje. Ficam de fora os alunos que já saíram do Lake, cerca de 0,3%. A partir de 01/10, a base vem do snapshot e é exata.

## Abordagem

### Banco (2 migrations, em produção via MCP, como nas fases anteriores)
1. **`eng_base_ativa_na_data(p_ies uuid, p_data date)`**, uma função nova.
   - Devolve as mesmas colunas de `eng_base_ativa`: `sanarflix_user_id`, `id_ies`, `nome`, `email`, `semestre`.
   - A fonte depende da data:
     - `p_data >= eng_hoje()` → `eng_base_ativa(p_ies)` (zero regressão);
     - existe snapshot em `p_data` → `dim_aluno_b2b_snapshot` naquele dia, com o mesmo filtro (`lower(btrim(perfil))='aluno'`, `status_atual='ativo'`, semestre de 1 a 12);
     - senão → `dim_aluno_b2b` (mesmo filtro de perfil e semestre, mas sem `status_atual`) com algum intervalo cobrindo `p_data`, comparando no dia de São Paulo (`valid_from`/`valid_until AT TIME ZONE 'America/Sao_Paulo'`); usar `DISTINCT` para os intervalos sobrepostos.
   - `STABLE`. Privilégios iguais aos de `eng_base_ativa` (conferir), com REVOKE explícito de `public, anon, authenticated` e GRANT só a quem precisa.
2. **`get_gestor_engajamento_visao_geral`**: só acrescenta campos, sem mudar nenhum dos atuais.
   - `kpis.baseAtivaFim`: contagem de `eng_base_ativa_na_data(v_ies, p_fim)` com o mesmo filtro de `p_semestre`. O semestre é o da data: do snapshot quando existe, senão o atual.
   - `periodo.dataBase` = `p_fim`.
   - `baseAtiva` continua igual, porque segue como denominador do resto da tela.
   - Com `p_aluno`, o card de base não aparece, então pode ser `null`.
   - **Antes:** checar drift entre a definição em produção e a última migration versionada, e reescrever a partir da definição de produção.
   - Atualizar `v_criterio` só se a frase sobre a base precisar mudar ("acesso ativo hoje"). Preferir deixar a frase como está e explicar no tooltip do card.

### Front
- `src/features/gestor/api/types-engajamento.ts`: `baseAtivaFim?: number | null` em `kpis` e `dataBase?: string` em `periodo`.
- `src/features/gestor/components/engajamento/KpisEngajamento.tsx`, card `kpi-base-ativa`:
  - valor = `k.baseAtivaFim ?? k.baseAtiva`;
  - rodapé: "alunos com acesso vigente" quando `periodo.fim === periodo.hoje`, senão "alunos com acesso em {dd/mm/aaaa}";
  - tooltip (`CRITERIO.baseAtiva`) explicando que é a foto do último dia do período, e que os outros indicadores usam a base de hoje.
- O "X de Y" de Alunos engajados continua com `k.baseAtiva`, como você decidiu. O tooltip deixa isso claro.
- Testes:
  - `src/features/gestor/__tests__/engajamento/VisaoGeralTopo.test.tsx`: casos novos para período terminando hoje (valor e rodapé de hoje) e no passado (valor de `baseAtivaFim` e data no rodapé);
  - fixture `src/features/gestor/__tests__/fixtures/engajamento/visaoGeral.ts`.

### Fora do escopo (registrar, não fazer)
- **Exportar (CSV/PDF):** a linha "Base ativa" continua com a base de hoje (`exportarEngajamento.ts`). Se a IES usar o export para conferir a cobrança, vale um ajuste depois.
- **Admin → Engajamento da rede** (`KpisRede`, `RankingIes`): outra RPC, sem mudança.
- **Popular o histórico anterior a 01/10/2026** com atributos da época: não existe fonte.

## Fluxo de trabalho
- Worktree nova via `nova-tarefa.ps1` (ler `work\LEIA-ME.txt`), branch a partir da `main` (`d9f678ab`). Nada de editar em `sanarflix-principal`.
- Conferir o project_id `gvqvrmkizemwsasmupmo` antes de qualquer SQL. Uma migration por peça, com o arquivo renomeado para a versão de produção.
- Commit, push e PR só com o seu OK.

## Verificação
1. **Função nova, antes de aplicar** (ensaio em bloco `DO` com `RAISE EXCEPTION`):
   - para todos os dias com snapshot e todas as IES, a contagem é igual à do snapshot;
   - `p_data = hoje` dá o mesmo resultado de `eng_base_ativa`;
   - o caminho por intervalos, aplicado aos dias com snapshot, fica dentro dos 0,3% medidos.
2. **FAI** (`2c458bcb-98f0-4dc2-8b43-298e85298845`):
   - fim em 31/10 → 102;
   - fim em 24/11 → 102;
   - fim em 25/11 → 185;
   - fim em 30/11 → 90;
   - fim hoje → 90.
3. **Não regressão (DoD do D17):**
   - `get_gestor_engajamento_visao_geral` da PARACATU e de mais 2 IES, comparando só `->'data'`: JSON idêntico ao de antes, exceto os 2 campos novos, para períodos terminando hoje e no passado;
   - nenhuma outra função `eng_*` ou `get_gestor_engajamento_*` muda;
   - `eng_refresh_log` sem erro novo em 24 h.
4. **Testes:**
   - Vitest dos arquivos tocados;
   - suíte do gestor = baseline (25 falhas conhecidas);
   - `tsc --noEmit -p tsconfig.app.json`.
5. **Navegador:**
   - dev server da worktree na porta 8080, Engajamento da FAI como admin;
   - "Últimos 6 meses" → 90 e "alunos com acesso vigente";
   - "Personalizado" de 01/11 a 24/11 → 102 e "alunos com acesso em 24/11/2026";
   - screenshot como prova.

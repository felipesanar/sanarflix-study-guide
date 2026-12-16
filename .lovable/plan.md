# Exportação da Visão Geral: incluir simulados sem proficiência (% de acerto)

## O que está acontecendo

Os simulados de 13/10 e 23/10 não aparecem na aba "Alunos" porque nenhuma proficiência foi carregada para eles, em nenhuma IES. As respostas existem:

| Simulado | Alunos com respostas (todas as IES) | Finalizados em Valença | Proficiências carregadas |
|---|---|---|---|
| Simulado UNIATENAS - 13/10/26 | 500 | 95 | 0 |
| Simulado UNIATENAS - 23/10/26 | 746 | 63 | 0 |
| Simulado UNIATENAS - Ciclo Básico - 01/12/26 (referência) | 1161 finalizados | 85 | 1118 |

A planilha só cria coluna para simulado que tem proficiência, então os dois ficam de fora. Não é um defeito do botão Exportar.

## O que vai mudar

Na aba **Alunos** da planilha (XLSX) da Visão Geral do gestor:

1. Simulado com respostas mas sem proficiência passa a virar coluna, com o **percentual de acerto** de cada aluno.
2. O título dessas colunas deixa claro que é outra métrica: `<nome do simulado> — % de acerto`. As colunas com proficiência continuam como estão.
3. Todas as colunas de simulado ficam em ordem cronológica, misturando as duas métricas (13/10 e 23/10 entram entre 10/09 e 01/12).
4. A linha 3 (explicação das colunas) ganha uma frase dizendo quais colunas são % de acerto e por quê (proficiência ainda não carregada).
5. Aluno que não fez o simulado continua com célula vazia, nunca zero.
6. Quando a proficiência desses simulados for carregada, a coluna passa sozinha a mostrar proficiência, sem novo ajuste.

## O que não muda

- Colunas A–F ("Simulados com nota", "Última proficiência", Grupo, Tendência): continuam calculadas só com proficiência. Percentual de acerto não entra nessas contas.
- A tabela de alunos na tela, os gráficos e os indicadores da Visão Geral e do Detalhamento.
- O PDF e as demais abas da planilha.
- Nenhum dado existente é alterado ou apagado.

## Detalhes técnicos

**Banco (migration aditiva, uma função nova; `get_gestor_alunos` não é alterada)**

- `public.get_gestor_alunos_acerto_sem_tri(p_ies_id uuid, p_semestre text) RETURNS jsonb`, `STABLE SECURITY DEFINER`, `search_path = public`.
- Mesmas guardas de `get_gestor_alunos`: papel admin/gestor/gestor_grupo, `gestor_pode_acessar_ies`, validação de `p_semestre`.
- Mesmo conjunto `sims` (type `simulado_enamed`, sem pai, status ativo/encerrado, regra de `liberacao_desempenho`), restrito aos que **não** têm linha em `resultados_alunos_tri` para a IES.
- Pares (aluno, simulado) vindos de `gestor_coorte_simulado`, para respeitar o semestre congelado e excluir quem tem papel (admin, gestor etc.).
- Acerto = acertos / questões respondidas válidas, a partir de `answer_progress` (coluna `simulado`) com `questoes_simulado.anulada = false`. Antes de fixar o denominador, conferir a fórmula já usada em `get_gestor_aluno`/`get_gestor_detalhamento` e usar a mesma.
- Retorno: lista de `{ simuladoId, nome, dataRef, alunos: [{ alunoId, acertoPct }] }`.
- `REVOKE` de PUBLIC/anon e `GRANT EXECUTE` para `authenticated`.

**Front (somente a exportação)**

- `src/features/gestor/api/queries.ts` + tipos: hook novo para a RPC, habilitado só quando o bloco "alunos" está selecionado no diálogo.
- `src/features/gestor/components/DialogExportarDados.tsx`: busca o novo dado, inclui no estado de carregamento/erro e repassa a `exportarRecorte`. Conferir se o seletor de simulados do diálogo lista 13/10 e 23/10; se listar, a seleção também filtra as colunas de acerto.
- `src/features/gestor/lib/exportarRecorte.ts` (`montarAbaAlunos`): mescla as colunas de acerto às de proficiência em ordem de data, título com sufixo "— % de acerto", formato de percentual na célula, nota da linha 3 atualizada.

**Testes**

- `src/features/gestor/__tests__/exportarRecorteXlsx.test.ts`: simulado sem proficiência vira coluna com sufixo "% de acerto"; ordem cronológica mista; aluno ausente = célula vazia; colunas E/F não mudam com a entrada do acerto.

**Conferência após aplicar**

- Rodar a RPC nova para Valença e comparar com contagem direta: 95 alunos no 13/10 e 63 no 23/10 (antes do filtro de coorte).

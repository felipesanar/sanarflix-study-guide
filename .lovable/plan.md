# Ficha do aluno não carrega na Visão Geral do gestor

## O que está acontecendo

Ao abrir um aluno no componente "Alunos", a tela pede a ficha dele ao servidor e o servidor desiste antes de responder. Na sessão do print, os 11 pedidos da ficha (`get_gestor_aluno`) falharam com a mesma resposta: tempo limite da consulta esgotado (8 segundos para usuários logados). Telefone e desempenho por área, que são pedidos separados, responderam normalmente — por isso só o bloco central mostra "Não foi possível carregar este aluno", e "Tentar novamente" nunca resolve.

## Causa confirmada

Para montar a ficha de **um** aluno, a consulta refaz as contas da **IES inteira** em todos os simulados selecionados:

- Na Visão Geral a ficha é pedida com os 12 simulados da IES (Paracatu, 910 usuários).
- Para marcar quais áreas são "críticas" na IES, a consulta lê todas as respostas de todos os alunos nesses simulados: 299.400 respostas, contra 600 do próprio aluno.
- Só essa parte levou cerca de 4 segundos medida isoladamente; a busca das tentativas de todos os alunos levou mais 1,2 segundo. Somadas ao restante (a lista de alunos da IES é montada duas vezes), passam do limite de 8 segundos.

Não é um problema dos dados do aluno nem da tela: vale para qualquer aluno de IES grande com muitos simulados, e também para a mesma ficha aberta pelo Detalhamento.

## O que será feito

1. Medir a consulta atual por etapas, com um usuário gestor simulado, para registrar o tempo de cada parte antes de mexer.
2. Reescrever a consulta da ficha mantendo exatamente o mesmo resultado e as mesmas regras de acesso:
   - tudo que é do aluno (participação, acertos, acerto por área, semestre na data) passa a ler só as respostas dele;
   - a posição no simulado continua vindo das notas de proficiência da IES, que são poucas linhas;
   - a marcação de "área crítica" da IES continua existindo, mas calculada uma única vez e por um caminho mais curto.
3. Criar um índice nas respostas para que a conta de "área crítica" da IES não precise abrir cada resposta uma a uma.
4. Conferir:
   - o resultado novo é idêntico ao antigo para uma amostra de alunos de Paracatu e de outra IES (com e sem participação, com e sem nota de proficiência);
   - a ficha responde bem abaixo do limite (alvo: menos de 2 segundos) com os 12 simulados;
   - as recusas continuam valendo: sem login, gestor de outra IES e aluno de outra IES.
5. Abrir a ficha na tela, se for possível obter uma sessão de gestor; caso contrário, avisar que a conferência visual fica com você.

## Fora do escopo

- Nenhuma mudança visual ou de textos na ficha.
- Nenhuma mudança nas regras de proficiência, posição, variação ou área crítica.
- Aumentar o tempo limite do servidor: esconderia o problema e deixaria a ficha lenta.

## Detalhes técnicos

- Migration aditiva: `CREATE OR REPLACE FUNCTION public.get_gestor_aluno(uuid, uuid, uuid[])`, mesma assinatura, mesmo envelope `{data, meta}`, mesmas guardas (`has_role`, `gestor_pode_acessar_ies`, aluno da IES sem papel). Sem `DELETE`/`TRUNCATE`. Frontend inalterado.
- CTEs `coorte` e `alunos` chamam `gestor_coorte_simulado` duas vezes (uma dentro de `gestor_roster_recorte`); passar a materializar a coorte uma vez.
- `ultima`/`ultima_fb`/`tentativas` do aluno: filtrar por `p_aluno_id`. A versão da IES fica restrita ao cálculo de `areas_ies`.
- `areas_ies`: agregar por `question_id` antes de juntar com `questoes_simulado`, mantendo o mesmo conjunto de tentativas (última por aluno e simulado-pai, dentro da coorte e do roster) para não mudar o resultado de `critica`.
- Índice: `CREATE INDEX IF NOT EXISTS ... ON public.answer_progress (user_id, simulado) INCLUDE (question_id, correct)` para leitura só pelo índice. Tabela com cerca de 1,47 milhão de linhas.
- Verificação por bloco `DO` com claims de gestor simulados e `EXPLAIN (ANALYZE)`; comparação antigo × novo guardando a definição atual sob nome temporário durante o teste e removendo-a ao final.
- Se a medição do passo 1 apontar outra etapa como dominante, o ajuste segue a medição; o contrato de saída não muda.

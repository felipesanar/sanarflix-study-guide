# Corrigir erro ao marcar "Questão por questão" na exportação da Visão Geral

## Causa confirmada

Ao marcar "Questão por questão", a exportação pede as questões do simulado ao servidor sem informar o filtro de grande área. O servidor exige esse campo (mesmo vazio) e recusa o pedido, então a tela mostra "Não foi possível carregar todo o conteúdo selecionado".

- Reproduzi a chamada exatamente como a exportação envia: o servidor responde "função não encontrada" (404).
- A mesma chamada com o filtro de área vazio é aceita. É assim que a tela de Detalhamento envia, por isso lá funciona.
- Não é específico da IES Luís Eduardo Magalhães: acontece em qualquer IES, com qualquer simulado. "Tentar novamente" nunca resolve.

## Segundo problema no mesmo caminho

A exportação pede até 300 questões de uma vez, mas o servidor entrega no máximo 100 por pedido. Hoje existem 3 simulados com mais de 100 questões válidas (o maior tem 143). Neles, depois da correção acima, o arquivo sairia com só as 100 primeiras, sem aviso.

## O que será feito

1. Enviar o filtro de área vazio no pedido de questões da exportação, para o servidor aceitar a chamada.
2. Buscar as questões em páginas de 100 até completar o total informado pelo servidor. O arquivo só é liberado quando todas chegarem; se faltar alguma, a mensagem de erro continua aparecendo.
3. Teste automático cobrindo os dois pontos: o pedido sempre leva o campo de área, e um simulado com mais de 100 questões sai completo.
4. Conferir na tela o bloco "Questão por questão" marcado sem erro e os botões de download liberados.

## Fora do escopo

- Nenhuma alteração no banco.
- Tela de Detalhamento, PDF/planilha (layout e colunas) e os demais blocos da exportação permanecem como estão.

## Detalhes técnicos

- `src/features/gestor/api/queries.ts`
  - `useQuestoes`: enviar `p_area: paginacao.area ?? null` (hoje `undefined` é descartado pelo JSON; `p_area` não tem DEFAULT em `get_gestor_questoes`, gerando PGRST202). Corrige também qualquer chamador futuro que omita `area`.
  - Novo hook `useQuestoesExportacao(filtros, habilitado)`, no mesmo molde de `useAlunosExportacao`: `p_page_size: 100`, laço por `totalPages`, concatena `data`, confere `length === total` e lança erro se não bater; `p_sort: 'numero'`, `p_area: null`.
- `src/features/gestor/components/DialogExportarDados.tsx`: trocar `useQuestoes(..., { page: 1, pageSize: 300 })` por `useQuestoesExportacao`; `isLoading`/`isError`/`refetch` seguem ligados como hoje.
- Teste em `src/features/gestor/__tests__/` com `supabase.rpc` simulado (2 páginas, 143 questões; argumentos contêm `p_area: null`).

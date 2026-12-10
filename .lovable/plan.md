# Exportar Engajamento também em PDF

## O que muda para o gestor
- O botão **Exportar** das três abas do Engajamento (Visão geral, Questões, Conteúdos) passa a abrir um pequeno menu com duas opções: **Excel** (como hoje) e **PDF**.
- O PDF traz exatamente os mesmos números e seções do Excel da aba atual, já com os filtros aplicados (período, semestre, aluno, tipo).

## Visual do PDF (guia de marca)
- Faixa de cabeçalho vinho com a logo SanarFlix Academy (versão toda vermelha em selo branco), igual ao PDF de Liberações.
- À direita da faixa: "Relatório de Engajamento – <aba>", nome da IES e data de exportação.
- Logo abaixo, uma linha discreta com o recorte (período · semestre · aluno · tipo).
- Cada seção (Indicadores, Mês a mês, Hábito, Recência etc.) com título em vinho e régua, tabela com cabeçalho vinho e linhas alternadas rosa-claro/branco.
- Indicadores principais em cartões, como na tela.
- Rodapé em todas as páginas: linha vinho, "SanarFlix Academy", data de geração e "Página X de Y".
- Nome do arquivo igual ao do Excel, terminando em .pdf.

## Detalhes técnicos
- `BotaoExportarAba.tsx`: `BotaoExportar` vira DropdownMenu (Excel / PDF), mesmo estilo de gatilho; cada aba passa as mesmas `secoes*` para os dois formatos — sem nova consulta ao servidor.
- Novo `src/features/gestor/lib/exportarEngajamentoPdf.ts`: converte `SecaoCsv[]` em seções PDF (jsPDF + autotable já no projeto), reaproveitando cores `COR` de `relatorioPdf.ts` e o carregamento da logo `/sanarflix-academy-lockup-red.png`.
- `nomeArquivoExportacao` ganha extensão opcional.
- Teste unitário: o PDF gerado para cada aba contém os títulos das seções e o nome da IES; o nome do arquivo termina em `.pdf`.
- Verificação: gerar PDFs de exemplo e conferir visualmente as páginas.

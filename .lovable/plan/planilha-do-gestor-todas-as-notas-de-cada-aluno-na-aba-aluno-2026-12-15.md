# Planilha do gestor: todas as notas de cada aluno na aba "Alunos"

## Resposta sobre a célula F4 ("Última proficiência")

Conferi no banco: o número **é a proficiência, não o percentual de acerto**.

Exemplo da Alexandra Pelissari Martins, no simulado "UNIATENAS (4º Ano) - 23/06/26":

- Proficiência (nota TRI, escala 0 a 100): **64,4** — é o que a planilha mostra.
- Percentual de acerto: 51 de 96 questões = **53,1%** — não é o que a planilha mostra.

O dado está certo. O que engana é a apresentação: o título traz "(%)" e a célula mostra "64,4%", como se fosse percentual.

## O que vai mudar na aba "Alunos"

1. **Uma coluna por simulado**, a partir da coluna G, com a proficiência do aluno em cada um, como no arquivo-objetivo.
   - Ordem: do simulado mais antigo para o mais recente.
   - Título da coluna: nome do simulado.
   - Aluno que não fez o simulado: célula vazia, nunca zero.
2. **Linha de explicação** na linha 3 (hoje vazia): "Colunas G a …: proficiência (0–100) de cada aluno em cada simulado. Célula vazia = aluno não fez o simulado (dado não medido, nunca zero)."
3. **Colunas A a F continuam como estão** (Aluno, Semestre, Grupo, Tendência, Simulados com nota, Última proficiência).
4. **Correção do "%"**: a coluna F e as novas colunas passam a mostrar a nota como número com uma casa decimal (64,4), sem o símbolo "%". O título da F vira "Última proficiência (0–100)".
   - Isso difere do arquivo-objetivo, que ainda mostra "%" nessas colunas. Se preferir manter o "%", é só dizer.
5. **Simulados escolhidos no arquivo**: se o gestor selecionar simulados específicos na tela de exportação, as colunas novas trazem só esses. Sem seleção, vêm todos os simulados com resultado.

## Fora do escopo

- As outras abas da planilha não mudam.
- O PDF não muda. Ele tem a mesma coluna "Última proficiência" com "%"; posso corrigir depois, se quiser.
- Nada muda no banco.

## Detalhes técnicos

- `src/features/gestor/lib/exportarRecorte.ts`, bloco `alunos` de `exportarRecorteXlsx`:
  - Extrair uma função pura `montarAbaAlunos(dados)` que devolve a matriz de linhas e a lista de colunas de simulado, para poder testar sem gravar arquivo.
  - Colunas de simulado: ids na ordem em que aparecem em `LinhaAluno.proficiencias` (ordem cronológica da RPC `get_gestor_alunos`), casados **por `simuladoId`**, nunca por posição. Filtrar por `dados.simuladosIds` quando houver.
  - Nome da coluna: `visaoGeral.evolucao[].nome` pelo id; reserva em um novo campo opcional `nomesSimulados` (id → nome) em `DadosExportRecorte`, preenchido pelo cronograma em `DialogExportarDados.tsx`. Sem nome conhecido: "Simulado N".
  - Formato numérico `0.0` (sem "%") na coluna F e nas colunas de simulado; `!cols` com largura 18 para cada coluna nova; cabeçalho congelado mantido.
- `src/features/gestor/components/DialogExportarDados.tsx`: passar `nomesSimulados` a partir de `itensCronograma`.
- Teste novo em `src/features/gestor/__tests__/exportarRecorteXlsx.test.ts`:
  - aluno com notas em dois de três simulados gera valor nas colunas certas e célula vazia na terceira;
  - a coluna F repete a última nota existente;
  - com `simuladosIds` informado, só as colunas escolhidas aparecem.

# Fase 4 — TRI com Angoff (22/12/2026)

O código desta fase fica fora deste repositório.

## Onde está

- **Motor vivo** (OneDrive, `tri_questoes_supabase\01_process\tri_enamed`): `run.py` ganhou `--angoff` e
  `rasch_engine.py` ganhou `solve_theta_for_proportion`. Só acréscimos.
- **Backup e histórico:** repositório git local `C:\Users\joao.nader\work\tri_motor` (sem remoto).
  `43f7e08` é o motor como estava; `b83a784` é o `--angoff`.
- **Skill:** `tri_motor\skill\tri-enamed-supabase` e o pacote `tri_motor\dist\tri-enamed-supabase.skill`.
  Novos: `references/modo_canonico.md` e `scripts/entregar.py`. A skill instalada **não** foi atualizada.

## Verificado

- Sem `--angoff`, 15 CSVs idênticos byte a byte entre o motor antigo e o novo (padrão, enamed,
  freeze-scale, scale-params, item-params; dados da UNIVILLE de 22/12).
- 11 testes (`python -m unittest discover tests`).
- O SQL de `modo_canonico.md` roda em produção (leitura).
- Ensaio H/2026, só B2B, sem identificadores e sem envio: 83 alunos após o corte, 100 itens
  calibrados, θ de corte 0,6831, DA 11,27, MA 52,30; nota média 56,9, 39 proficientes (47,0%).
  Na escala 65/15 seriam 51 (61,4%).

## Antes da rodada oficial do H/2026

- Definir se há aplicação B2C do H/2026; ela muda a calibração.

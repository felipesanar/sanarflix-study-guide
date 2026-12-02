import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@/test/utils';
import { TabelaAlunosSimulado } from '@/features/gestor/components/TabelaAlunosSimulado';
import { TagInativo } from '@/features/gestor/components/tabela';
import type { AlunoNoSimulado } from '@/features/gestor/api/types';

/**
 * Selo "Inativo" (iniciativa "inativar, não excluir", Fase 5): o aluno inativo
 * continua no histórico de simulados do gestor, marcado. As RPCs emitem
 * `inativo: boolean`; ausente (RPC antiga) conta como ativo.
 */

const aluno = (over: Partial<AlunoNoSimulado>): AlunoNoSimulado => ({
  id: 'a1',
  nome: 'Ana',
  semestre: 12,
  participou: true,
  acertos: 60,
  proficiencia: 72,
  situacao: 'proficiente',
  ...over,
});

describe('TagInativo', () => {
  it('rotula em texto e explica no nome acessível', () => {
    render(<TagInativo />);
    const tag = screen.getByTestId('tag-inativo');
    expect(tag).toHaveTextContent('Inativo');
    expect(tag).toHaveAccessibleName(/aluno inativo/i);
  });
});

describe('TabelaAlunosSimulado — selo Inativo', () => {
  it('marca só o aluno inativo; ativo e campo ausente ficam sem selo', () => {
    render(
      <TabelaAlunosSimulado
        alunos={[
          aluno({ id: 'a1', nome: 'Ana', inativo: true }),
          aluno({ id: 'a2', nome: 'Bruno', inativo: false }),
          aluno({ id: 'a3', nome: 'Carla' }),
        ]}
        multiSimulado={false}
      />,
    );

    expect(within(screen.getByTestId('linha-aluno-a1')).getByTestId('tag-inativo')).toBeInTheDocument();
    expect(within(screen.getByTestId('linha-aluno-a2')).queryByTestId('tag-inativo')).toBeNull();
    expect(within(screen.getByTestId('linha-aluno-a3')).queryByTestId('tag-inativo')).toBeNull();
  });

  it('o inativo continua com nota e situação (histórico preservado)', () => {
    render(<TabelaAlunosSimulado alunos={[aluno({ id: 'a1', inativo: true })]} multiSimulado={false} />);
    const linha = screen.getByTestId('linha-aluno-a1');
    expect(within(linha).getByTestId('celula-proficiencia')).not.toHaveTextContent('—');
    expect(within(linha).getByText('Proficiente')).toBeInTheDocument();
  });
});

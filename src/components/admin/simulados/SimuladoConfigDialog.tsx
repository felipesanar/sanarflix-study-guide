/**
 * Fatia C1 — diálogo de criação/edição de simulado. Na criação, o primeiro passo escolhe o tipo:
 * canônico (diálogo próprio), vinculado, especial ou avulso. Vinculado e especial são criados
 * pelo banco a partir do canônico; o avulso mantém o fluxo da planilha.
 */
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { datetimeLocalToBrazilISO, brazilISOToDatetimeLocal } from '@/utils/timezone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { logAdminAction } from '@/services/admin/logAction';
import { updateSimulado, setSimuladoType } from '@/services/admin/simulados';
import {
  criarSimuladoVinculado,
  definirModoTri,
  listarCanonicos,
  type Canonico,
  type ItemMapa,
  type ModoTri,
} from '@/services/admin/canonicos';
import { modoTriPadrao, rotuloCanonico } from '@/features/simulados-canonicos/rotulos';
import ExcluirSimuladoButton from './ExcluirSimuladoButton';
import CampoPlanilha, { imagensBloqueiam } from './CampoPlanilha';
import NovoCanonicoDialog from './NovoCanonicoDialog';
import OrdemPropria from './OrdemPropria';
import SeletorTri from './SeletorTri';
import { imagensParaEnvio, uploadSimuladoImages, type ParsedFile } from './planilhaQuestoes';
import type { Modalidade } from '@/services/admin/contratoSimulados';
import { cn } from '@/lib/utils';
import type { IES, Simulado } from './ProvasTab';

type TipoSimulado = 'simulado_enamed' | 'trilha';
type Origem = 'canonico' | 'vinculado' | 'especial' | 'avulso';

const ORIGENS: Array<{ id: Origem; titulo: string; descricao: string }> = [
  { id: 'canonico', titulo: 'Canônico', descricao: 'Cadastrar as questões e o Angoff uma vez (A, B, C… do ano).' },
  { id: 'vinculado', titulo: 'Vinculado', descricao: 'Aplicar um canônico numa IES, na mesma ordem.' },
  { id: 'especial', titulo: 'Especial', descricao: 'Aplicar um canônico em outra ordem ou fora do TRI.' },
  { id: 'avulso', titulo: 'Avulso', descricao: 'Planilha própria, sem canônico (trilhas e casos fora do padrão).' },
];

const DURACAO_OPCOES = [
  { value: 120, label: '2h' },
  { value: 180, label: '3h' },
  { value: 240, label: '4h' },
  { value: 300, label: '5h' },
  { value: 360, label: '6h' },
];

/**
 * Status calculado a partir das datas para SALVAR — mesma regra de
 * `ProvasTab.calcularStatus` (usada para EXIBIR), incluindo `data_encerramento`
 * passada. Recebe o status BRUTO DO BANCO (`Simulado.statusDb`, não o
 * computado `Simulado.status`) e o PRESERVA quando for 'encerrado' — editar um
 * simulado encerrado MANUALMENTE nunca deve reativá-lo silenciosamente
 * (achado de auditoria P1). Quando o encerramento é apenas computado (banco
 * 'ativo', `data_encerramento` no passado), o cálculo roda normalmente: se o
 * admin estender a data para o futuro, a prova volta a 'ativo' (reabertura
 * intencional); se a data continuar no passado, o resultado permanece
 * 'encerrado' pelo próprio cálculo de data.
 *
 * NUNCA devolve 'aguardando'. A RLS do aluno (`simulados_admin` e
 * `questoes_simulado`) exige `status = 'ativo' AND (data_liberacao IS NULL OR
 * data_liberacao <= now())`, ou seja, ela já segura a liberação pela própria
 * `data_liberacao`. Persistir 'aguardando' para uma data futura deixava o
 * simulado invisível para sempre: nada (cron, trigger, função) promove
 * 'aguardando' para 'ativo' quando a data chega. 'Agendado' é só um estado de
 * EXIBIÇÃO calculado pela data (`ProvasTab.calcularStatus`, monitor). Por isso
 * `dataLiberacaoISO` não entra no cálculo; um simulado preso em 'aguardando' no
 * banco volta a 'ativo' ao ser reeditado.
 */
function calcularStatusSalvar(
  _dataLiberacaoISO: string | null,
  dataEncerramentoISO: string | null,
  statusBancoAtual: 'aguardando' | 'ativo' | 'encerrado' | null,
): 'ativo' | 'encerrado' {
  const agora = new Date();
  if (statusBancoAtual === 'encerrado') return 'encerrado';
  if (dataEncerramentoISO && new Date(dataEncerramentoISO) < agora) return 'encerrado';
  return 'ativo';
}

const FORM_INITIAL = {
  nome: '',
  descricao: '',
  dataLiberacao: '',
  liberarImediatamente: false,
  dataEncerramento: '',
  liberacaoDesempenho: 'imediato' as 'imediato' | 'agendado' | 'ao_encerrar',
  dataLiberacaoDesempenho: '',
  // Agenda (§6.4, decisão do Felipe 03/08): quem marca modalidade e data de
  // realização é o admin (B2B) nesta tela, não o CX. `null` é um estado real
  // em produção (boa parte das provas ainda não tem modalidade definida).
  modalidade: null as Modalidade | null,
  dataRealizacao: '',
  tipo: null as TipoSimulado | null,
  // §6.4: sem esta intenção explícita a RPC nunca sincroniza
  // `data_agendada_original`, e uma data nova OFICIAL acordada com a IES fica
  // marcada como "Reagendado" no cronograma do gestor para sempre. Não é
  // derivável de "o admin mexeu na data": remarcar e oficializar são as duas
  // coisas que o §6.4 precisa distinguir, e só o admin sabe qual é qual.
  dataDefinitiva: false,
};

export interface SimuladoConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  simulado: Simulado | null;
  iesList: IES[];
  /** Chamado após salvar com sucesso — o chamador fecha o diálogo e recarrega a lista. */
  onSaved: () => void;
  /** Chamado quando o que foi salvo é um canônico, que não aparece na lista de provas. */
  onCanonicoSalvo?: () => void;
}

export default function SimuladoConfigDialog({
  open,
  onOpenChange,
  mode,
  simulado,
  iesList,
  onSaved,
  onCanonicoSalvo,
}: SimuladoConfigDialogProps) {
  const [form, setForm] = useState(FORM_INITIAL);
  const [selectedIES, setSelectedIES] = useState<string[]>([]);
  const [duracaoMinutos, setDuracaoMinutos] = useState(DURACAO_OPCOES[0].value);
  const [iesPopoverOpen, setIesPopoverOpen] = useState(false);

  const [parsedFile, setParsedFile] = useState<ParsedFile | null>(null);
  const [ignoreImageWarning, setIgnoreImageWarning] = useState(false);
  const [saving, setSaving] = useState(false);

  const [origem, setOrigem] = useState<Origem | null>(null);
  const [canonicos, setCanonicos] = useState<Canonico[] | null>(null);
  const [canonicoId, setCanonicoId] = useState('');
  const [ordemPropria, setOrdemPropria] = useState(true);
  const [mapa, setMapa] = useState<ItemMapa[] | null>(null);
  // `null` = ainda não escolhido: vale o padrão do canônico (ou o modo atual, na edição).
  const [modoEscolhido, setModoEscolhido] = useState<ModoTri | null>(null);
  const receberMapa = useCallback((m: ItemMapa[] | null) => setMapa(m), []);

  // Valor original de `data_liberacao` (ISO) no momento em que o diálogo abriu em modo
  // edição, e se o admin alterou o agendamento NESTA sessão de edição. Usados no save
  // para não reescrever `data_liberacao` para "agora" só porque o simulado já estava
  // liberado (achado de auditoria P2) — só sobrescrevemos se o usuário de fato mexeu.
  const [dataLiberacaoOriginalISO, setDataLiberacaoOriginalISO] = useState<string | null>(null);
  const [scheduleChanged, setScheduleChanged] = useState(false);

  // Reseta/preenche o formulário sempre que o diálogo abre.
  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && simulado) {
      const agora = new Date();
      const dataLib = simulado.data_liberacao ? new Date(simulado.data_liberacao) : null;
      setForm({
        nome: simulado.nome,
        descricao: simulado.descricao ?? '',
        dataLiberacao: simulado.data_liberacao ? brazilISOToDatetimeLocal(simulado.data_liberacao) : '',
        liberarImediatamente: dataLib ? dataLib <= agora : false,
        dataEncerramento: simulado.data_encerramento ? brazilISOToDatetimeLocal(simulado.data_encerramento) : '',
        liberacaoDesempenho: simulado.liberacao_desempenho,
        dataLiberacaoDesempenho: simulado.data_liberacao_desempenho
          ? brazilISOToDatetimeLocal(simulado.data_liberacao_desempenho)
          : '',
        // CRÍTICO: se isto não carregar os valores atuais, o save abaixo (que
        // manda `atualizarAgenda` ligado no caso normal) mandaria null e
        // apagaria modalidade/data_realizacao/data_agendada_original do banco —
        // era exatamente esse o risco levantado na Task 10.
        modalidade: simulado.modalidade,
        dataRealizacao: simulado.data_realizacao ? brazilISOToDatetimeLocal(simulado.data_realizacao) : '',
        tipo: simulado.tipo,
        // Sempre desmarcado ao abrir: "definitiva" é uma afirmação sobre ESTA
        // edição, não um atributo do simulado. Herdar do save anterior faria o
        // admin oficializar uma remarcação sem perceber.
        dataDefinitiva: false,
      });
      setSelectedIES(simulado.ies_ids);
      setDuracaoMinutos(simulado.duracao_minutos);
      setDataLiberacaoOriginalISO(simulado.data_liberacao);
      setScheduleChanged(false);
    } else {
      setForm(FORM_INITIAL);
      setSelectedIES([]);
      setDuracaoMinutos(DURACAO_OPCOES[0].value);
      setDataLiberacaoOriginalISO(null);
      setScheduleChanged(false);
    }
    setParsedFile(null);
    setIgnoreImageWarning(false);
    setOrigem(null);
    setCanonicoId('');
    setOrdemPropria(true);
    setMapa(null);
    setModoEscolhido(null);
  }, [open, mode, simulado]);

  const vinculada = origem === 'vinculado' || origem === 'especial';
  const canonicoDaEdicao = mode === 'edit' ? simulado?.canonico_id ?? null : null;
  const precisaDeCanonicos = open && (vinculada || canonicoDaEdicao !== null);

  useEffect(() => {
    if (!precisaDeCanonicos) return;
    let cancelado = false;
    listarCanonicos()
      .then((lista) => !cancelado && setCanonicos(lista))
      .catch((err) => {
        if (cancelado) return;
        setCanonicos([]);
        toast.error('Não foi possível carregar os canônicos', { description: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      cancelado = true;
    };
  }, [precisaDeCanonicos]);

  const publicados = canonicos?.filter((c) => c.status === 'publicado') ?? [];
  const canonico = canonicos?.find((c) => c.id === (canonicoDaEdicao ?? canonicoId)) ?? null;
  const modoOriginal: ModoTri = simulado?.modo_tri ?? 'sem_angoff';
  const modoTri: ModoTri =
    modoEscolhido ?? (mode === 'edit' ? modoOriginal : vinculada ? modoTriPadrao(canonico) : 'sem_angoff');

  // Trava de encerramento (alerta + preservação no save) considera o status DO
  // BANCO (`statusDb`), não o computado (`status`) — este último também vira
  // 'encerrado' quando `data_encerramento` já passou mesmo com o banco em
  // 'ativo', e nesse caso estender a data para o futuro deve reabrir a prova
  // normalmente em vez de ficar preso no encerramento manual.
  const simuladoEncerrado = mode === 'edit' && simulado?.statusDb === 'encerrado';

  // Avisos NÃO-bloqueantes sobre a agenda (§6.4 / decisão 03/08): em produção,
  // 25 das 44 provas são online sem `data_liberacao` e 2 têm
  // `data_encerramento < data_liberacao` — validar travaria o save dessas
  // provas. Por isso isto só ilumina o problema perto do campo, sem impedir
  // salvar (mesma decisão consciente da Task 10 para o resto da agenda).
  const avisoOnlineSemDataLiberacao =
    form.modalidade === 'online' && !form.dataLiberacao && !form.liberarImediatamente;
  // A RPC `admin_update_simulado` tem um guard DURO neste caso:
  // `IF v_modalidade = 'presencial' AND v_data_realizacao IS NULL THEN RAISE`.
  // Mandar `atualizarAgenda: true` aqui faria o save inteiro estourar com erro
  // de banco na cara do admin — e é um estado real em produção, não hipotético.
  //
  // Optamos por degradar SÓ o bloco de agenda em vez de travar o botão: travar
  // impediria o admin de corrigir nome, IES ou datas de uma prova que já está
  // nesse estado hoje, que é justamente quem mais precisa ser editada. Com
  // `atualizarAgenda: false` a RPC preserva modalidade/data_realizacao do banco
  // e o resto do formulário grava normalmente — daí o aviso abaixo precisar
  // dizer, com todas as letras, que esses dois campos ficaram de fora.
  const avisoPresencialSemDataRealizacao = form.modalidade === 'presencial' && !form.dataRealizacao;
  const atualizarAgenda = !avisoPresencialSemDataRealizacao;
  // Comparação lexicográfica é segura aqui: os dois valores estão no mesmo
  // formato "YYYY-MM-DDTHH:mm" (datetime-local), então ordena como data.
  const avisoEncerramentoAntesDoInicio =
    !!form.dataLiberacao && !!form.dataEncerramento && form.dataEncerramento < form.dataLiberacao;

  const toggleIES = (id: string, checked: boolean) => {
    setSelectedIES((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)));
  };

  const removeIES = (id: string) => setSelectedIES((prev) => prev.filter((x) => x !== id));

  const origemPronta =
    mode === 'edit' ||
    (origem === 'avulso' && parsedFile !== null && !imagensBloqueiam(parsedFile, ignoreImageWarning)) ||
    (vinculada && canonico !== null && (origem !== 'especial' || !ordemPropria || mapa !== null));

  const canSave =
    !saving &&
    form.nome.trim() !== '' &&
    selectedIES.length > 0 &&
    form.modalidade !== null &&
    form.tipo !== null &&
    !avisoPresencialSemDataRealizacao &&
    origemPronta;

  const handleSave = async () => {
    if (!canSave) return;
    try {
      setSaving(true);
      const agora = new Date();
      // Em edição, só recalculamos `data_liberacao` se o admin de fato mexeu no
      // agendamento nesta sessão — do contrário mantemos o valor original tal como
      // veio do banco (achado P2: antes, editar um simulado já liberado reescrevia
      // `data_liberacao` para "agora" a cada save, mesmo sem o admin tocar na data).
      let dataRealizacaoISO = form.dataRealizacao ? datetimeLocalToBrazilISO(form.dataRealizacao) : null;
      const isPresencial = form.modalidade === 'presencial';
      let dataLiberacaoISO: string | null;
      if (isPresencial) {
        // Presencial: aluno nunca acessa pela plataforma — Início = Término =
        // data de realização e o simulado é gravado como encerrado.
        dataLiberacaoISO = dataRealizacaoISO;
      } else if (mode === 'edit' && !scheduleChanged) {
        dataLiberacaoISO = dataLiberacaoOriginalISO;
      } else if (form.liberarImediatamente) {
        dataLiberacaoISO = agora.toISOString();
      } else if (form.dataLiberacao) {
        dataLiberacaoISO = datetimeLocalToBrazilISO(form.dataLiberacao);
      } else {
        dataLiberacaoISO = null;
      }
      // Online: data de realização = Início.
      if (!isPresencial) dataRealizacaoISO = dataLiberacaoISO;
      const dataEncerramentoISO = isPresencial
        ? dataRealizacaoISO
        : form.dataEncerramento ? datetimeLocalToBrazilISO(form.dataEncerramento) : null;
      // Preserva 'encerrado' ao editar (achado P1) SOMENTE quando o encerramento foi
      // manual/persistido no banco (`simulado.statusDb`).
      const statusCalculado = isPresencial
        ? 'encerrado'
        : calcularStatusSalvar(
            dataLiberacaoISO,
            dataEncerramentoISO,
            mode === 'edit' ? simulado?.statusDb ?? null : null,
          );
      const dataLiberacaoDesempenhoISO =
        form.liberacaoDesempenho === 'agendado' && form.dataLiberacaoDesempenho
          ? datetimeLocalToBrazilISO(form.dataLiberacaoDesempenho)
          : null;

      if (mode === 'edit' && simulado) {
        // Antes do resto: se o banco recusar o modo, nada é salvo pela metade.
        if (modoTri !== modoOriginal) await definirModoTri(simulado.id, modoTri);
        // Escrita via RPC `admin_update_simulado`, não mais `.from().update()`
        // direto (decisão do Felipe em 28/07, escopo extra da Task 10 da Fase
        // 0b): a RPC audita no mesmo commit e deriva `data_agendada_original`
        // (§6.4), que é o que faz a tag "Reagendado" sumir sozinha. Dois
        // caminhos de escrita convivendo deixavam metade das mudanças sem
        // auditoria e sem a derivação.
        //
        // `atualizarAgenda` (decisão do Felipe, 03/08): quem marca modalidade e
        // data de realização é o admin (equipe B2B) NESTA tela, não o CX — este
        // dialog agora conhece os dois campos (carregados a partir do registro
        // no `useEffect` acima) e os manda de volta a cada save. Sem o
        // `useEffect` carregar os valores atuais, isto apagaria a agenda a cada
        // edição — daí o comentário CRÍTICO ali. A única exceção é presencial
        // sem data de realização, onde a RPC daria RAISE (ver `atualizarAgenda`).
        await updateSimulado({
          simuladoId: simulado.id,
          nome: form.nome,
          descricao: form.descricao || null,
          dataLiberacao: dataLiberacaoISO,
          dataEncerramento: dataEncerramentoISO,
          duracaoMinutos,
          status: statusCalculado,
          iesIds: selectedIES,
          liberacaoDesempenho: form.liberacaoDesempenho,
          dataLiberacaoDesempenho: dataLiberacaoDesempenhoISO,
          atualizarAgenda,
          modalidade: form.modalidade,
          dataRealizacao: dataRealizacaoISO,
          definitiva: form.dataDefinitiva,
        });
        if (form.tipo && form.tipo !== simulado.tipo) {
          await setSimuladoType(simulado.id, form.tipo);
        }



        // Sem `logAdminAction` aqui: a RPC já grava `editar_simulado` em
        // `admin_audit_log` no mesmo commit. Chamar os dois daria duas linhas
        // de auditoria por save.

        toast.success('Simulado atualizado!', { description: 'As configurações foram salvas com sucesso.' });
      } else if (vinculada) {
        if (!canonico || !form.tipo) return;
        await criarSimuladoVinculado({
          canonicoId: canonico.id,
          nome: form.nome,
          descricao: form.descricao || null,
          duracaoMinutos,
          status: statusCalculado,
          iesIds: selectedIES,
          dataLiberacao: dataLiberacaoISO,
          dataEncerramento: dataEncerramentoISO,
          liberacaoDesempenho: form.liberacaoDesempenho,
          dataLiberacaoDesempenho: dataLiberacaoDesempenhoISO,
          modalidade: form.modalidade,
          dataRealizacao: dataRealizacaoISO,
          tipo: form.tipo,
          modoTri,
          mapa: origem === 'especial' && ordemPropria ? mapa : null,
        });
        // Sem `logAdminAction`: a RPC já grava `criar_simulado_vinculado`.
        toast.success('Simulado criado com sucesso!', { description: `${canonico.questoes} questões do ${rotuloCanonico(canonico)}.` });
      } else {
        if (!parsedFile) return;
        const { data: novoSimulado, error: insertError } = await supabase
          .from('simulados_admin')
          .insert({
            nome: form.nome,
            descricao: form.descricao || null,
            data_liberacao: dataLiberacaoISO,
            data_encerramento: dataEncerramentoISO,
            duracao_minutos: duracaoMinutos,
            status: statusCalculado,
            ies_ids: selectedIES,
            liberacao_desempenho: form.liberacaoDesempenho,
            data_liberacao_desempenho: dataLiberacaoDesempenhoISO,
            modalidade: form.modalidade,
            data_realizacao: dataRealizacaoISO,
            data_agendada_original: dataRealizacaoISO,
            type: form.tipo,
            modo_tri: modoTri,
          })
          .select()
          .single();
        if (insertError) throw insertError;

        const { urlsByOrdem, partialErrors, fatalError } = await uploadSimuladoImages(
          { simulado_id: novoSimulado.id },
          imagensParaEnvio(parsedFile.questoes, (q) => q.ordem),
        );

        const questoesComSimuladoId = parsedFile.questoes.map((q) => {
          const { _embeddedEnunciado, _embeddedEnunciado2, _embeddedComentario, ...clean } = q;
          const slotUrls = urlsByOrdem[q.ordem] ?? {};
          return {
            ...clean,
            simulado_id: novoSimulado.id,
            imagem: slotUrls.enunciado ?? clean.imagem ?? null,
            imagem_2: slotUrls.enunciado2 ?? clean.imagem_2 ?? null,
            imagem_comentario: slotUrls.comentario ?? clean.imagem_comentario ?? null,
          };
        });

        const { error: questoesError } = await supabase.from('questoes_simulado').insert(questoesComSimuladoId);
        if (questoesError) {
          await supabase.from('simulados_admin').delete().eq('id', novoSimulado.id);
          throw questoesError;
        }

        if (fatalError) {
          toast.error('Simulado criado, mas as imagens não subiram', {
            description: `${fatalError}. Anexe manualmente pelo editor de cada questão depois.`,
          });
        } else if (partialErrors.length > 0) {
          const amostra = partialErrors.slice(0, 3).map((e) => `Q${e.ordem}${e.slot ? `/${e.slot}` : ''}: ${e.message}`).join(' · ');
          toast.error(`${partialErrors.length} imagem(ns) falharam`, {
            description: `${amostra}${partialErrors.length > 3 ? ' …' : ''}.`,
          });
        }

        await logAdminAction('criar_simulado', null, { simulado_id: novoSimulado.id, nome: form.nome });

        toast.success('Simulado criado com sucesso!', { description: `${parsedFile.questoes.length} questões foram adicionadas.` });
      }

      onSaved();
    } catch (err) {
      toast.error('Erro ao salvar simulado', { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'create' && origem === 'canonico' && open) {
    return <NovoCanonicoDialog onOpenChange={onOpenChange} onVoltar={() => setOrigem(null)} onSaved={onCanonicoSalvo ?? onSaved} />;
  }

  if (mode === 'create' && origem === null) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo simulado</DialogTitle>
            <DialogDescription>Que tipo de simulado?</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {ORIGENS.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setOrigem(o.id)}
                className="rounded-xl border p-4 text-left transition-colors hover:border-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="block text-sm font-semibold">{o.titulo}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{o.descricao}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>
            {mode === 'edit' ? 'Editar simulado' : `Novo simulado · ${ORIGENS.find((o) => o.id === origem)?.titulo}`}
          </DialogTitle>
          <DialogDescription>
            {mode === 'edit'
              ? `Atualize as configurações de "${simulado?.nome}".`
              : origem === 'avulso'
                ? 'Envie a planilha e configure o simulado.'
                : 'Escolha o canônico e configure a aplicação.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {mode === 'create' && origem === 'avulso' && (
            <CampoPlanilha
              rotulo="Planilha de questões (.xlsx) *"
              parsed={parsedFile}
              onParsed={(p, nomeArquivo) => {
                setParsedFile(p);
                if (p && !form.nome) setForm((prev) => ({ ...prev, nome: nomeArquivo }));
              }}
              imagens={{ ignorarAviso: ignoreImageWarning, onIgnorarAviso: setIgnoreImageWarning }}
            />
          )}

          {mode === 'create' && vinculada && (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="simulado-canonico">Simulado canônico *</Label>
                <Select
                  value={canonicoId || undefined}
                  onValueChange={(v) => {
                    setCanonicoId(v);
                    setMapa(null);
                    setModoEscolhido(null);
                  }}
                >
                  <SelectTrigger id="simulado-canonico">
                    <SelectValue placeholder={canonicos ? 'Selecione' : 'Carregando…'} />
                  </SelectTrigger>
                  <SelectContent>
                    {publicados.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {rotuloCanonico(c)} — {c.nome_interno} ({c.questoes} questões,{' '}
                        {c.angoff_questoes ? `Angoff ${c.angoff_questoes}` : 'sem Angoff'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {canonicos && publicados.length === 0 && (
                  <p className="text-xs text-destructive">Nenhum canônico publicado. Crie ou publique um primeiro.</p>
                )}
              </div>
              {origem === 'especial' && (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={ordemPropria}
                    onCheckedChange={(c) => {
                      setOrdemPropria(!!c);
                      setMapa(null);
                    }}
                  />
                  Ordem própria (a IES aplica as questões em outra ordem)
                </label>
              )}
              {origem === 'especial' && ordemPropria && canonico && (
                <OrdemPropria key={canonico.id} canonicoId={canonico.id} onMapa={receberMapa} />
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="simulado-nome">Nome *</Label>
            <Input
              id="simulado-nome"
              value={form.nome}
              onChange={(e) => setForm((prev) => ({ ...prev, nome: e.target.value }))}
              placeholder="Ex: Simulado ENAMED 2024"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="simulado-descricao">Descrição</Label>
            <Textarea
              id="simulado-descricao"
              value={form.descricao}
              onChange={(e) => setForm((prev) => ({ ...prev, descricao: e.target.value }))}
              placeholder="Descrição opcional do simulado"
            />
          </div>

          <div className="space-y-2">
            <Label>IES responsáveis *</Label>
            <div className="flex flex-wrap items-center gap-2">
              {selectedIES.map((id) => {
                const nome = iesList.find((i) => i.id === id)?.nome ?? id;
                return (
                  <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                    {nome}
                    <button type="button" onClick={() => removeIES(id)} className="text-muted-foreground hover:text-foreground">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
              <Popover open={iesPopoverOpen} onOpenChange={setIesPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="h-7 gap-1 rounded-full">
                    <Plus className="h-3 w-3" /> Adicionar
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-2" align="start">
                  <div className="max-h-60 space-y-1 overflow-y-auto">
                    {iesList.length === 0 ? (
                      <p className="px-2 py-1.5 text-sm text-muted-foreground">Carregando IES…</p>
                    ) : (
                      iesList.map((ies) => (
                        <label key={ies.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
                          <Checkbox checked={selectedIES.includes(ies.id)} onCheckedChange={(c) => toggleIES(ies.id, !!c)} />
                          {ies.nome}
                        </label>
                      ))
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            {selectedIES.length === 0 && <p className="text-xs text-destructive">Selecione ao menos uma IES.</p>}
          </div>

          <div className="space-y-2">
            <Label>Duração *</Label>
            <div className="flex gap-2">
              {DURACAO_OPCOES.map((opcao) => (
                <Button
                  key={opcao.value}
                  type="button"
                  size="sm"
                  variant={duracaoMinutos === opcao.value ? 'default' : 'outline'}
                  className="rounded-full"
                  onClick={() => setDuracaoMinutos(opcao.value)}
                >
                  {opcao.label}
                </Button>
              ))}
            </div>
          </div>

          {simuladoEncerrado && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Esta prova está encerrada</AlertTitle>
              <AlertDescription>
                Salvar não a reabre — o status "Encerrado" é mantido mesmo que você altere as datas abaixo.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-2 border-t pt-4">
            <Label htmlFor="simulado-tipo">Tipo do simulado<span aria-hidden="true"> *</span></Label>
            <Select
              value={form.tipo ?? undefined}
              onValueChange={(v) => setForm((prev) => ({ ...prev, tipo: v as TipoSimulado }))}
            >
              <SelectTrigger id="simulado-tipo" className="max-w-xs">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="simulado_enamed">Simulado ENAMED</SelectItem>
                <SelectItem value="trilha">Trilha</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Só simulados ENAMED aparecem para o gestor.</p>
          </div>

          {canonicoDaEdicao && canonico && (
            <p className="text-xs text-muted-foreground">
              Aplicação do canônico <strong>{rotuloCanonico(canonico)}</strong>. O canônico não se troca; as questões são
              editadas na aba Canônicos.
            </p>
          )}
          <SeletorTri value={modoTri} onChange={setModoEscolhido} canonico={vinculada || canonicoDaEdicao ? canonico : null} />

          <div className="space-y-2">
            <Label htmlFor="simulado-modalidade">Modalidade<span aria-hidden="true"> *</span></Label>
            <Select
              value={form.modalidade ?? undefined}
              onValueChange={(v) => setForm((prev) => ({ ...prev, modalidade: v as Modalidade }))}
            >
              <SelectTrigger id="simulado-modalidade" className="max-w-xs">
                <SelectValue placeholder="Selecione a modalidade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="presencial">Presencial</SelectItem>
              </SelectContent>
            </Select>
            {form.modalidade === 'online' && (
              <p className="text-xs text-muted-foreground">
                Online: a data de realização é a mesma do <strong>Início</strong> — quando o aluno pode começar a
                fazer a prova na plataforma.
              </p>
            )}
            {form.modalidade === 'presencial' && (
              <p className="text-xs text-muted-foreground">
                Presencial: o simulado é salvo como encerrado e não fica disponível para o aluno no site.
              </p>
            )}
          </div>

          {form.modalidade !== null && (
          <>
          {form.modalidade === 'presencial' && (
          <div className="space-y-2">
            <Label htmlFor="simulado-data-realizacao">
              Data de realização<span aria-hidden="true"> *</span>
            </Label>
            <Input
              id="simulado-data-realizacao"
              type="datetime-local"
              className="max-w-xs"
              value={form.dataRealizacao}
              onChange={(e) => setForm((prev) => ({ ...prev, dataRealizacao: e.target.value }))}
            />
            <p className="text-xs text-muted-foreground">Dia em que a prova presencial acontece.</p>
            {avisoPresencialSemDataRealizacao && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Simulado presencial precisa de data de realização para ser salvo.
              </p>
            )}
          </div>
          )}

          {form.modalidade === 'online' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Início</Label>
              <Input
                type="datetime-local"
                value={form.dataLiberacao}
                disabled={form.liberarImediatamente}
                onChange={(e) => {
                  setScheduleChanged(true);
                  setForm((prev) => ({ ...prev, dataLiberacao: e.target.value, liberarImediatamente: false }));
                }}
              />
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Checkbox
                  checked={form.liberarImediatamente}
                  onCheckedChange={(c) => {
                    setScheduleChanged(true);
                    setForm((prev) => ({ ...prev, liberarImediatamente: !!c, dataLiberacao: '' }));
                  }}
                />
                Liberar imediatamente ao salvar
              </label>
              {form.modalidade === 'online' && (
                <p className="text-xs text-muted-foreground">Data em que o aluno pode começar a fazer a prova.</p>
              )}
              {avisoOnlineSemDataLiberacao && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Simulado online sem data de início definida.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Término</Label>
              <Input
                type="datetime-local"
                value={form.dataEncerramento}
                onChange={(e) => setForm((prev) => ({ ...prev, dataEncerramento: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">Horário de Brasília (UTC−3).</p>
              {avisoEncerramentoAntesDoInicio && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Término é anterior ao início — confira as datas.
                </p>
              )}
            </div>
          </div>
          )}

          {/* §6.4 — só em edição: a criação insere direto em `simulados_admin`,
              onde `data_agendada_original` nasce junto com a data e "Reagendado"
              é impossível por construção. Um checkbox sem efeito ali seria mentira.

              Sem marcar, a RPC preserva `data_agendada_original` e o cronograma do
              gestor mostra "Reagendado" — correto para uma remarcação, falso
              positivo PERMANENTE para uma data nova oficial acordada com a IES.
              Só o admin sabe qual dos dois casos é este. */}
          {mode === 'edit' && (
            <div className="flex items-start gap-2 rounded-xl border border-dashed p-3">
              <Checkbox
                id="simulado-data-definitiva"
                checked={form.dataDefinitiva}
                onCheckedChange={(c) => setForm((prev) => ({ ...prev, dataDefinitiva: !!c }))}
                className="mt-0.5"
              />
              <div className="space-y-1">
                <Label htmlFor="simulado-data-definitiva" className="cursor-pointer text-xs font-medium">
                  Esta é a data definitiva acordada com a IES
                </Label>
                <p className="text-xs text-muted-foreground">
                  Marque quando a data acima passar a ser a data OFICIAL da prova. O cronograma do gestor
                  passa a tratá-la como o agendamento original e para de exibir “Reagendado”. Deixe
                  desmarcado para uma remarcação — aí a marca de reagendamento é o comportamento certo.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2 border-t pt-4">
            <Label>Regra de liberação de desempenho</Label>
            <Select
              value={form.liberacaoDesempenho}
              onValueChange={(v) => setForm((prev) => ({ ...prev, liberacaoDesempenho: v as typeof prev.liberacaoDesempenho }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="imediato">Liberar imediatamente ao finalizar</SelectItem>
                <SelectItem value="agendado">Liberar em data específica</SelectItem>
                <SelectItem value="ao_encerrar">Liberar quando o simulado encerrar</SelectItem>
              </SelectContent>
            </Select>
            {form.liberacaoDesempenho === 'agendado' && (
              <Input
                type="datetime-local"
                className="max-w-xs"
                value={form.dataLiberacaoDesempenho}
                onChange={(e) => setForm((prev) => ({ ...prev, dataLiberacaoDesempenho: e.target.value }))}
              />
            )}
          </div>
          </>
          )}
        </div>

        <div className="flex items-start justify-end gap-2 border-t px-6 py-4">
          {mode === 'edit' && simulado && (
            <ExcluirSimuladoButton simuladoId={simulado.id} simuladoNome={simulado.nome} onDeleted={onSaved} />
          )}
          {mode === 'create' && (
            <Button type="button" variant="ghost" className="mr-auto" onClick={() => setOrigem(null)} disabled={saving}>
              Voltar
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleSave} disabled={!canSave}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === 'edit' ? 'Atualizar simulado' : 'Salvar simulado'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

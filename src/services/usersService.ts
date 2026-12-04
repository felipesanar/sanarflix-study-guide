/**
 * Camada de serviço para administração de usuários (B2B/B2C).
 *
 * Encapsula as edge functions sensíveis (b2b-create-user, delete-user,
 * sync-user-auth, request-password-reset) para que admin components
 * deixem de chamar supabase.functions.invoke diretamente.
 *
 * Cada função aqui já tem CORS allowlist + rate limit + Zod no server
 * (ver Fase 2 do plano). Este service apenas tipa e centraliza o consumo.
 */
import { supabase } from '@/integrations/supabase/client';
import { Logger } from '@/utils/logger';

export interface CreateUserPayload {
  email: string;
  nome: string;
  id_ies: string;
  semestre?: number | null;
  matricula_ra?: string | null;
  /**
   * Validade opcional do acesso (ISO do instante em que o acesso termina).
   * Ausente = não alterar; null = tornar permanente; data = define/renova.
   */
  acesso_expira_em?: string | null;
  role?: 'aluno' | 'professor' | 'admin' | 'gestor' | 'gestor_grupo' | 'atendimento' | 'mentor';
}

export interface CreateUserResult {
  success: boolean;
  action?: 'created' | 'updated';
  userId?: string;
  email?: string;
  message?: string;
  /** Detalhes adicionais retornados pela edge function. */
  details?: {
    emailSent?: boolean;
    fieldsUpdated?: string[];
  };
  error?: string;
  code?: string;
}

export interface DeleteUsersPayload {
  user_id?: string;
  user_ids?: string[];
  ies_id?: string;
  semestre?: number | string;
  resolve_only?: boolean;
  cursor?: number;
  page_size?: number;
}

export interface DeleteUsersResult {
  success: boolean;
  user_ids?: string[];
  has_more?: boolean;
  next_cursor?: number | null;
  results?: {
    /** Fase 7: a edge `delete-user` só inativa; `deleted` é alias de `inativados`. */
    inativados?: string[];
    deleted: string[];
    failed: Array<{ id: string; nome: string; email: string; error: string }>;
  };
  error?: string;
}

export const usersService = {
  /**
   * Cria (ou recupera) um usuário B2B. Idempotente: se o email já existe
   * em auth mas não em public.users, recupera e sincroniza.
   */
  async createUser(payload: CreateUserPayload): Promise<CreateUserResult> {
    const { data, error } = await supabase.functions.invoke('b2b-create-user', {
      body: payload,
    });

    if (error) {
      // Supabase wraps HTTP errors em FunctionsHttpError com .context. Tenta
      // extrair o body JSON estruturado antes de cair no fallback genérico.
      let extractedError: string | undefined;
      let extractedCode: string | undefined;
      let extractedDetails: string | undefined;
      try {
        const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
        const body = (await ctx?.json?.()) as
          | { error?: string; code?: string; details?: string }
          | undefined;
        extractedError = body?.error;
        extractedCode = body?.code;
        extractedDetails = body?.details;
      } catch {
        // Body não-JSON ou indisponível — usa fallback.
      }
      Logger.error('[usersService.createUser] edge fn error', error);
      return {
        success: false,
        error: extractedError ?? 'Falha ao criar usuário',
        code: extractedCode,
        message: extractedDetails,
      };
    }

    return data as CreateUserResult;
  },

  /**
   * Inativa usuários (iniciativa "inativar, não excluir", Fase 7): bloqueia o
   * login e preserva notas, respostas e consumo. Vai pela edge `delete-user`
   * (que desde a Fase 7 só inativa); até 500 ids por chamada.
   */
  async inativar(userIds: string[], motivo?: string): Promise<DeleteUsersResult> {
    const { data, error } = await supabase.functions.invoke('delete-user', {
      body: { user_ids: userIds, motivo: motivo ?? null },
    });
    if (error) {
      Logger.error('[usersService.inativar] edge fn error', error);
      return { success: false, error: 'Falha ao inativar usuários' };
    }
    return data as DeleteUsersResult;
  },

  /** Reativa usuários inativos (RPC `admin_reativar_usuarios`, só admin). */
  async reativar(userIds: string[]): Promise<ReativarResult> {
    const { data, error } = await supabase.rpc('admin_reativar_usuarios', { p_user_ids: userIds });
    if (error) {
      Logger.error('[usersService.reativar]', error);
      return { success: false, reativados: [], ignorados: [], error: 'Falha ao reativar' };
    }
    const d = (data ?? {}) as { reativados?: string[]; ignorados?: Array<{ id: string; motivo: string }> };
    return { success: true, reativados: d.reativados ?? [], ignorados: d.ignorados ?? [] };
  },

  /**
   * Anonimiza um usuário (irreversível): some nome, e-mail, telefone, matrícula
   * e o login; notas e respostas ficam, ligadas ao mesmo id.
   */
  async anonimizar(userId: string, motivo?: string): Promise<{ success: boolean; nome?: string; error?: string }> {
    const { data, error } = await supabase.rpc('admin_anonimizar_usuario', {
      p_user_id: userId,
      p_motivo: motivo ?? null,
    });
    if (error) {
      Logger.error('[usersService.anonimizar]', error);
      return { success: false, error: error.message || 'Falha ao anonimizar' };
    }
    const d = (data ?? {}) as { anonimizado?: boolean; nome?: string; motivo?: string };
    return d.anonimizado ? { success: true, nome: d.nome } : { success: false, error: d.motivo || 'Não anonimizado' };
  },

  /**
   * Resolve IDs de usuários de uma IES (paginado). Use para iterar
   * antes de chamar `inativar`.
   */
  async resolveIesUsers(
    iesId: string,
    opts: { semestre?: number; cursor?: number; pageSize?: number } = {}
  ): Promise<DeleteUsersResult> {
    const { data, error } = await supabase.functions.invoke('delete-user', {
      body: {
        ies_id: iesId,
        resolve_only: true,
        semestre: opts.semestre,
        cursor: opts.cursor ?? 0,
        page_size: opts.pageSize ?? 500,
      },
    });
    if (error) {
      Logger.error('[usersService.resolveIesUsers] edge fn error', error);
      return { success: false, error: 'Falha ao listar usuários da IES' };
    }
    return data as DeleteUsersResult;
  },

  /**
   * Sincroniza um usuário entre auth.users e public.users (corrige drift).
   */
  async syncAuth(email: string): Promise<{ ok: boolean; error?: string }> {
    const { data, error } = await supabase.functions.invoke('sync-user-auth', {
      body: { email },
    });
    if (error || data?.error) {
      Logger.error('[usersService.syncAuth]', error || data?.error);
      return { ok: false, error: data?.error || 'Falha ao sincronizar' };
    }
    return { ok: true };
  },

  /**
   * Inicia o fluxo de reset de senha (server envia email via Novu).
   * Sempre retorna sucesso silencioso, mesmo se o email não existir
   * (anti-enumeração — comportamento server-side).
   */
  async requestPasswordReset(email: string): Promise<{ ok: boolean }> {
    const { data, error } = await supabase.functions.invoke('request-password-reset', {
      body: { email },
    });
    if (error) {
      Logger.error('[usersService.requestPasswordReset]', error);
      return { ok: false };
    }
    return { ok: !!data?.success };
  },

  /**
   * Atualiza em lote o email de alunos. Backend bloqueia roles protegidas,
   * self-update e colisões. Notifica o novo email e invalida sessões.
   * Cap de 50 linhas por invocação — o cliente deve paginar lotes maiores.
   */
  async bulkUpdateEmail(
    rows: Array<{ email_antigo: string; email_novo: string }>,
  ): Promise<BulkEmailUpdateResult> {
    const { data, error } = await supabase.functions.invoke('admin-bulk-update-email', {
      body: { rows },
    });
    if (error) {
      Logger.error('[usersService.bulkUpdateEmail]', error);
      const ctxStatus = (error as { context?: { status?: number } })?.context?.status;
      // Tenta extrair o body JSON estruturado do erro (validation_error, etc.)
      // para que o componente exiba o motivo real em vez do texto genérico.
      let extractedError: string | undefined;
      let extractedDetails: string | undefined;
      try {
        const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
        const body = (await ctx?.json?.()) as
          | { error?: string; details?: unknown }
          | undefined;
        extractedError = body?.error;
        if (body?.details) {
          extractedDetails =
            typeof body.details === 'string'
              ? body.details
              : JSON.stringify(body.details);
        }
      } catch {
        // Body não-JSON — usa fallback.
      }
      const msg = (error?.message || '').toLowerCase();
      const isAuth =
        ctxStatus === 401 ||
        extractedError === 'unauthorized' ||
        msg.includes('unauthorized') ||
        msg.includes('invalid token') ||
        msg.includes('jwt') ||
        msg.includes('auth session missing');
      let finalError: string;
      if (isAuth) finalError = 'session_expired';
      else if (extractedError === 'validation_error')
        finalError = extractedDetails
          ? `Validação no servidor: ${extractedDetails}`
          : 'Validação no servidor falhou';
      else if (extractedError === 'rate_limited')
        finalError = 'Muitas chamadas — aguarde 1 minuto e tente novamente';
      else if (extractedError === 'forbidden')
        finalError = 'Sem permissão (apenas admins podem usar este recurso)';
      else finalError = extractedError || 'Falha ao atualizar emails em lote';
      return {
        success: false,
        error: finalError,
        results: [],
        summary: { total: 0, updated: 0, failed: 0 },
      };
    }
    return data as BulkEmailUpdateResult;
  },
};

export interface ReativarResult {
  success: boolean;
  reativados: string[];
  ignorados: Array<{ id: string; motivo: string }>;
  error?: string;
}

export interface BulkEmailUpdateRowResult {
  email_antigo: string;
  email_novo: string;
  status: 'updated' | 'failed';
  reason?: string;
  user_id?: string;
}

export interface BulkEmailUpdateResult {
  success: boolean;
  error?: string;
  results: BulkEmailUpdateRowResult[];
  summary: { total: number; updated: number; failed: number };
}


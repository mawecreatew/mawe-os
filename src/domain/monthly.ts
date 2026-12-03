/**
 * Rotinas do mês: o que a agência faz todo dia 1 ou todo último dia do mês
 * (relatório do site, relatório do Google, cobrança da mensalidade...).
 * Cada rotina aparece nos Avisos no dia certo e fica lá até ser marcada como
 * feita naquele mês. Funções puras, testáveis.
 */
import { lastDayOfMonth, monthKey, monthLabelLong, shiftMonth, type ISODate } from '../core/dates.ts';
import { createId } from '../core/id.ts';
import type { ActionContext } from './operations.ts';
import type { AppData, ID, MonthlyRoutine, RoutineWhen } from './types.ts';

export const WHEN_LABEL: Record<RoutineWhen, string> = { inicio: 'Todo dia 1', fim: 'Todo último dia do mês' };

/** Sugestões para criar com um clique (o cliente é escolhido no formulário). */
export const ROUTINE_SUGGESTIONS: Array<Pick<MonthlyRoutine, 'title' | 'when' | 'howTo'> & { needsClient: boolean }> = [
  {
    title: 'Enviar o relatório do site',
    when: 'inicio',
    needsClient: true,
    howTo: 'Abrir Relatórios dos sites, anotar os números do mês passado no Clarity, baixar o PDF e mandar pelo WhatsApp com uma mensagem curta.',
  },
  {
    title: 'Enviar o relatório do Google',
    when: 'inicio',
    needsClient: true,
    howTo: 'Abrir o Perfil da Empresa do cliente, anotar visualizações, ligações e pedidos de rota do mês passado e mandar o resumo pelo WhatsApp.',
  },
  {
    title: 'Responder as avaliações do Google',
    when: 'fim',
    needsClient: true,
    howTo: 'Responder todas as avaliações novas do mês, com o nome da pessoa e um agradecimento de verdade.',
  },
  {
    title: 'Conferir as mensalidades do mês',
    when: 'inicio',
    needsClient: false,
    howTo: 'Ver no Financeiro quem já pagou a mensalidade e mandar o lembrete para quem ainda não pagou.',
  },
  {
    title: 'Fechar o mês da agência',
    when: 'fim',
    needsClient: false,
    howTo: 'Conferir entradas e saídas no Financeiro, ver as metas do mês e combinar as prioridades do mês que vem.',
  },
];

export function routineDate(r: Pick<MonthlyRoutine, 'when'>, month: string): ISODate {
  return r.when === 'inicio' ? `${month}-01` : lastDayOfMonth(month);
}

function doneKey(id: ID, month: string): string {
  return `${id}:${month}`;
}

export function isRoutineDone(data: AppData, id: ID, month: string): boolean {
  return Boolean(data.monthlyDone?.[doneKey(id, month)]);
}

export interface RoutineDue {
  routine: MonthlyRoutine;
  month: string;
  date: ISODate;
  overdue: boolean;
}

/**
 * Rotinas que já chegaram no dia e ainda não foram feitas. Olha o mês atual e
 * o anterior (a rotina do último dia do mês passado continua aparecendo até
 * ser feita).
 */
export function routinesDue(data: AppData, today: ISODate): RoutineDue[] {
  const current = monthKey(today);
  const months = [shiftMonth(current, -1), current];
  const due: RoutineDue[] = [];
  for (const routine of data.monthlyRoutines ?? []) {
    if (!routine.active) continue;
    // Vale para o mês atual mesmo se foi criada depois do dia; dos meses
    // anteriores, só o que já existia na data.
    const created = routine.createdAt.slice(0, 10);
    for (const month of months) {
      const date = routineDate(routine, month);
      if (date > today) continue;
      if (month !== current && date < created) continue;
      if (isRoutineDone(data, routine.id, month)) continue;
      due.push({ routine, month, date, overdue: date < today });
    }
  }
  return due;
}

export function routineSubtitle(data: AppData, due: RoutineDue): string {
  const client = due.routine.clientId ? data.clients.find((c) => c.id === due.routine.clientId)?.company : null;
  return [client, monthLabelLong(due.month)].filter(Boolean).join(' · ');
}

export type RoutineInput = Pick<MonthlyRoutine, 'title' | 'when' | 'clientId' | 'ownerIds' | 'howTo'>;

export function saveRoutine(draft: AppData, id: ID | null, input: RoutineInput, ctx: ActionContext): MonthlyRoutine {
  const title = input.title.trim();
  if (!title) throw new Error('Escreva o que precisa ser feito.');
  if (input.clientId && !draft.clients.some((c) => c.id === input.clientId)) throw new Error('Cliente não encontrado.');
  if (!Array.isArray(draft.monthlyRoutines)) draft.monthlyRoutines = [];
  const clean = { title, when: input.when === 'fim' ? 'fim' : 'inicio', clientId: input.clientId || null, ownerIds: input.ownerIds, howTo: input.howTo.trim() } as const;
  if (id) {
    const r = draft.monthlyRoutines.find((x) => x.id === id);
    if (!r) throw new Error('Rotina não encontrada.');
    Object.assign(r, clean);
    return r;
  }
  const r: MonthlyRoutine = { id: createId('rot'), ...clean, active: true, createdAt: ctx.now.toISOString() };
  draft.monthlyRoutines.push(r);
  return r;
}

export function deleteRoutine(draft: AppData, id: ID): void {
  draft.monthlyRoutines = (draft.monthlyRoutines ?? []).filter((r) => r.id !== id);
  for (const key of Object.keys(draft.monthlyDone ?? {})) if (key.startsWith(`${id}:`)) delete draft.monthlyDone![key];
}

export function setRoutineActive(draft: AppData, id: ID, active: boolean): void {
  const r = (draft.monthlyRoutines ?? []).find((x) => x.id === id);
  if (r) r.active = active;
}

export function setRoutineDone(draft: AppData, id: ID, month: string, done: boolean, ctx: ActionContext): void {
  if (!draft.monthlyDone || typeof draft.monthlyDone !== 'object') draft.monthlyDone = {};
  const key = doneKey(id, month);
  if (done) draft.monthlyDone[key] = ctx.now.toISOString();
  else delete draft.monthlyDone[key];
  // Guarda só os últimos 12 meses de marcações.
  const oldest = shiftMonth(month, -12);
  for (const k of Object.keys(draft.monthlyDone)) if (k.split(':')[1] < oldest) delete draft.monthlyDone[k];
}

/** Rotinas na ordem da tela: primeiro as do dia 1, depois as do fim do mês. */
export function sortedRoutines(data: AppData): MonthlyRoutine[] {
  return [...(data.monthlyRoutines ?? [])].sort((a, b) => (a.when === b.when ? a.title.localeCompare(b.title) : a.when === 'inicio' ? -1 : 1));
}

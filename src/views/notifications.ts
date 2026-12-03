/**
 * Avisos: tudo que venceu ou vence hoje e é seu (ou da agência toda), numa
 * lista só. É o mesmo número do sininho do topo e do item Avisos do menu.
 * Embaixo ficam as rotinas do mês (dia 1 e último dia), que viram avisos
 * sozinhas no dia certo.
 */
import { registerActions, registerForms } from '../core/events.ts';
import { pluralize } from '../core/format.ts';
import { html, type SafeHtml } from '../core/html.ts';
import { notificationsFor } from '../domain/insights.ts';
import { ROUTINE_SUGGESTIONS, WHEN_LABEL, deleteRoutine, isRoutineDone, routineDate, saveRoutine, setRoutineActive, setRoutineDone, sortedRoutines } from '../domain/monthly.ts';
import { resolvePeople } from '../domain/people.ts';
import type { MonthlyRoutine, RoutineWhen } from '../domain/types.ts';
import { monthKey } from '../core/dates.ts';
import { allowed, requirePermission, store, today } from '../app/context.ts';
import type { View } from '../app/view.ts';
import { avatarStack, badge, button, emptyState, pageHeader, panel } from '../ui/components.ts';
import { formActions, selectField, textareaField, textField } from '../ui/forms.ts';
import { icon } from '../ui/icons.ts';
import { closeModal, confirmAction, openModal, toast } from '../ui/overlay.ts';
import { peopleField, readPeople } from '../ui/people-picker.ts';
import { focusRow } from './dashboard.ts';

function findRoutine(id: string | undefined): MonthlyRoutine | undefined {
  return (store().data.monthlyRoutines ?? []).find((r) => r.id === id);
}

function openRoutineForm(routine?: MonthlyRoutine, preset?: Partial<MonthlyRoutine>): void {
  const { data } = store();
  const base = routine ?? preset;
  openModal({
    title: routine ? 'Editar rotina do mês' : 'Nova rotina do mês',
    description: 'A rotina aparece nos Avisos no dia escolhido e fica lá até ser marcada como feita naquele mês.',
    body: html`
      <form class="form" data-form="monthly:save" data-id="${routine?.id ?? ''}">
        ${textField({ name: 'title', label: 'O que fazer', value: base?.title, required: true, autofocus: true, placeholder: 'Ex.: Enviar o relatório do site' })}
        <div class="form-grid">
          ${selectField({ name: 'when', label: 'Quando', value: base?.when ?? 'inicio', options: [{ value: 'inicio', label: WHEN_LABEL.inicio }, { value: 'fim', label: WHEN_LABEL.fim }] })}
          ${selectField({
            name: 'clientId',
            label: 'Cliente',
            value: base?.clientId ?? '',
            emptyLabel: 'Rotina da agência (sem cliente)',
            options: [...data.clients].sort((a, b) => a.company.localeCompare(b.company)).map((c) => ({ value: c.id, label: c.company })),
          })}
        </div>
        ${peopleField({ name: 'ownerIds', label: 'Quem faz (vazio = agência toda)', data, value: base?.ownerIds ?? [] })}
        ${textareaField({ name: 'howTo', label: 'Como fazer', value: base?.howTo, rows: 3, placeholder: 'O passo a passo em poucas linhas.' })}
        ${formActions(routine ? 'Salvar alterações' : 'Criar rotina', routine ? button({ label: 'Excluir', action: 'monthly:delete', variant: 'danger', icon: 'trash', size: 'sm', data: { id: routine.id } }) : undefined)}
      </form>`,
  });
}

function routineRow(r: MonthlyRoutine, month: string, edit: boolean): SafeHtml {
  const { data } = store();
  const client = r.clientId ? data.clients.find((c) => c.id === r.clientId) : null;
  const done = isRoutineDone(data, r.id, month);
  const date = routineDate(r, month);
  return html`<li class="mroutine ${r.active ? '' : 'is-paused'}">
    <span class="mroutine__when">${icon('repeat', 15)} ${r.when === 'inicio' ? 'Dia 1' : 'Último dia'}</span>
    <div class="mroutine__main">
      <strong>${r.title}</strong>
      <span class="muted small">${client ? client.company : 'Agência'}${r.howTo ? ` · ${r.howTo}` : ''}</span>
    </div>
    <span class="mroutine__aside">
      ${!r.active ? badge('pausada', 'neutral') : done ? badge('feita este mês', 'success') : date <= today() ? badge('pendente', 'warning') : badge(`dia ${date.slice(8)}`, 'neutral')}
      ${avatarStack(data, r.ownerIds)}
      ${edit
        ? html`${button({ label: r.active ? 'Pausar' : 'Retomar', size: 'sm', variant: 'ghost', action: 'monthly:active', data: { id: r.id, value: r.active ? '' : '1' } })}
            ${button({ label: 'Editar', iconOnly: true, icon: 'edit', size: 'sm', variant: 'ghost', action: 'monthly:edit', data: { id: r.id } })}`
        : ''}
    </span>
  </li>`;
}

function routinesPanel(): SafeHtml {
  const { data } = store();
  const edit = allowed('tasks:edit');
  const list = sortedRoutines(data);
  const month = monthKey(today());
  return panel({
    title: 'Rotinas do mês',
    icon: 'repeat',
    count: list.length,
    action: edit ? button({ label: 'Nova rotina', action: 'monthly:new', variant: 'ghost', icon: 'plus', size: 'sm' }) : undefined,
    body: html`
      <p class="muted small">O que a agência faz todo dia 1 ou todo último dia do mês. No dia certo, a rotina vira um aviso aqui em cima e no Pra fazer hoje.</p>
      ${list.length ? html`<ul class="mroutines">${list.map((r) => routineRow(r, month, edit))}</ul>` : ''}
      ${edit
        ? html`<div class="mroutine-ideas"><span class="muted small">Sugestões:</span>${ROUTINE_SUGGESTIONS.map(
            (s, i) => html`<button type="button" class="chip" data-action="monthly:suggest" data-index="${i}">${icon('plus', 12)} ${s.title}${s.needsClient ? ' (por cliente)' : ''}</button>`,
          )}</div>`
        : ''}
    `,
  });
}

export const notificationsView: View = {
  title: () => 'Avisos',
  render: () => {
    const { data, currentUser } = store();
    const t = today();
    const items = notificationsFor(data, t, currentUser.id, { finance: allowed('finance:view') });
    const late = items.filter((i) => i.overdue);
    const sorted = [...late, ...items.filter((i) => !i.overdue)];
    return html`
      ${pageHeader({
        title: 'Avisos',
        subtitle: items.length ? `${pluralize(items.length, 'aviso', 'avisos')} para você hoje${late.length ? ` · ${pluralize(late.length, 'atrasado', 'atrasados')}` : ''}` : 'Nada pendente para você hoje',
      })}
      <div class="panel todo-panel">
        ${items.length
          ? html`<ul class="todos">${sorted.map((item) => focusRow(item, t))}</ul>`
          : emptyState({ icon: 'check', title: 'Tudo em dia', text: 'Prazos de entrega, follow-ups, prévias sem resposta, pagamentos, tarefas e rotinas do mês aparecem aqui no dia certo.' })}
      </div>
      <p class="muted small">${icon('info', 13)} Aparecem aqui os avisos com você como responsável e os da agência toda (sem responsável). A lista completa da equipe fica no Pra fazer hoje, no Início.</p>
      ${routinesPanel()}
    `;
  },
};

registerForms({
  'monthly:save': async (form, values) => {
    requirePermission('tasks:edit');
    const id = form.dataset.id || null;
    const owners = readPeople(values, 'ownerIds');
    await store().apply((draft, ctx) =>
      saveRoutine(
        draft,
        id,
        {
          title: values.text('title'),
          when: values.text('when') as RoutineWhen,
          clientId: values.optional('clientId'),
          ownerIds: owners.length ? resolvePeople(draft, owners) : [],
          howTo: values.text('howTo'),
        },
        ctx,
      ),
    );
    closeModal();
    toast(id ? 'Rotina atualizada.' : 'Rotina criada. Ela vira aviso no dia certo.');
  },
});

registerActions({
  'monthly:new': () => openRoutineForm(),
  'monthly:edit': (el) => openRoutineForm(findRoutine(el.dataset.id)),
  'monthly:suggest': (el) => {
    const s = ROUTINE_SUGGESTIONS[Number(el.dataset.index)];
    if (s) openRoutineForm(undefined, { title: s.title, when: s.when, howTo: s.howTo });
  },
  'monthly:active': async (el) => {
    requirePermission('tasks:edit');
    await store().apply((draft) => setRoutineActive(draft, el.dataset.id!, Boolean(el.dataset.value)));
  },
  'monthly:delete': async (el) => {
    const ok = await confirmAction({ title: 'Excluir rotina', text: 'A rotina para de aparecer nos avisos.', confirmLabel: 'Excluir' });
    if (!ok) return;
    await store().apply((draft) => deleteRoutine(draft, el.dataset.id!));
    closeModal();
    toast('Rotina excluída.');
  },
  'monthly:done': async (el) => {
    requirePermission('tasks:edit');
    const done = (el as HTMLInputElement).checked;
    await store().apply((draft, ctx) => setRoutineDone(draft, el.dataset.id!, el.dataset.month!, done, ctx));
    toast(done ? 'Rotina feita neste mês.' : 'Rotina reaberta.');
  },
});

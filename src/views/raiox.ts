/**
 * Raio-x digital do lead (Comercial › lead › Raio-x): a equipe marca o
 * checklist, confere o que vai no PDF e baixa o documento no formato de
 * celular, com o nome do cliente, para mandar na abordagem.
 */
import { formatShortDate } from '../core/dates.ts';
import { registerActions, registerForms } from '../core/events.ts';
import { cx, html, type SafeHtml } from '../core/html.ts';
import {
  BUSINESS_TYPES,
  RAIOX_POINTS,
  answeredCount,
  approachMessage,
  businessType,
  markRaioxSent,
  problemKeys,
  raioxMissing,
  raioxOf,
  raioxReport,
  setRaioxInfo,
  setRaioxNote,
  setRaioxStatus,
  suggestionText,
  suggestions,
  toggleRaioxItem,
  type RaioxReport,
  MAX,
} from '../domain/raiox.ts';
import { findOpportunity } from '../domain/selectors.ts';
import type { Opportunity, RaioxStatus } from '../domain/types.ts';
import { allowed, requirePermission, store, today } from '../app/context.ts';
import { button, notice, pageHeader, panel } from '../ui/components.ts';
import { selectField, textField } from '../ui/forms.ts';
import { icon } from '../ui/icons.ts';
import { toast } from '../ui/overlay.ts';

const STATUS_LABEL: Record<RaioxStatus, string> = { tem: 'Tem', incompleto: 'Incompleto', nao_tem: 'Não tem' };

// ---------------------------------------------------------------- Páginas do PDF (formato celular)

function symbol(size: number): SafeHtml {
  return html`<span class="rx-sym" style="width:${size}px;height:${size * 1.25}px;font-size:${size * 0.36}px"><span class="rx-sym__in"><span>m<i>a</i></span><span>we</span></span></span>`;
}

function footer(r: RaioxReport, arrow: boolean, tone: 'light' | 'dark' | 'wine' = 'light'): SafeHtml {
  return html`${arrow ? html`<div class="${cx('rx-more', `rx-more--${tone}`)}"><span>continue</span>${icon('arrowDown', 26)}</div>` : ''}
    <div class="${cx('rx-foot', `rx-foot--${tone}`, !arrow && 'rx-foot--alone')}"><span>MaweCreate | Raio-x · ${r.name}</span></div>`;
}

function pill(status: RaioxStatus): SafeHtml {
  return html`<span class="${cx('rx-pill', `rx-pill--${status}`)}">${STATUS_LABEL[status]}</span>`;
}

export function raioxPages(r: RaioxReport): SafeHtml {
  const [first, ...rest] = r.steps;
  const w = r.w;
  return html`
    <section class="rx-page rx-page--dark">
      <span class="rx-ring rx-ring--cover" aria-hidden="true"></span>
      <div class="rx-label">${symbol(40)}<span>Raio-x digital</span></div>
      <div class="rx-cover">
        <h1 class="rx-cover__name">${r.name}</h1>
        <p class="rx-cover__sub">O que hoje faz clientes escolherem ${w.outro_lugar}.</p>
      </div>
      <div class="rx-count"><span class="rx-count__n">${r.open}</span><span>${r.open === 1 ? 'ponto para' : 'pontos para'}<br />destravar</span></div>
      <div class="rx-cover__bottom">
        <p>${[r.segment, r.city].filter(Boolean).join(' · ')}<br />${formatShortDate(r.date)}</p>
        <div class="rx-more rx-more--dark rx-more--inline"><span>continue</span>${icon('arrowDown', 26)}</div>
      </div>
    </section>

    <section class="rx-page">
      <h2 class="rx-h">Como você aparece <mark>hoje</mark></h2>
      <div class="rx-rows">
        ${r.rows.map(
          (row) => html`<div class="rx-row"><div class="rx-row__top"><strong>${row.label}</strong>${pill(row.status)}</div><p>${row.note}</p></div>`,
        )}
      </div>
      ${footer(r, true)}
    </section>

    ${r.pains.length
      ? html`<section class="rx-page rx-page--wine">
          <span class="rx-ring rx-ring--wine" aria-hidden="true"></span>
          <h2 class="rx-h rx-h--sm">O que isso <mark>tira de você</mark> todo dia</h2>
          <div class="rx-pains">${r.pains.map((p) => html`<div class="rx-pain"><strong>${p.title}</strong><p>${p.text}</p></div>`)}</div>
          ${footer(r, true, 'wine')}
        </section>`
      : ''}

    ${first
      ? html`<section class="rx-page">
          <h2 class="rx-h">Um passo <mark>de cada vez</mark></h2>
          <div class="rx-first">
            <div class="rx-first__top"><span class="rx-tag">comece por aqui</span><span>${first.deadline}</span></div>
            <h3>${first.title}</h3>
            <p>${first.text}</p>
            <p class="rx-first__here"><b>${w.Na_sua}:</b> ${first.here}</p>
          </div>
          <ol class="rx-steps">
            ${rest.map((s) => html`<li><div class="rx-steps__top"><strong>${s.title}</strong><span>${s.deadline}</span></div><p>${s.text}</p></li>`)}
          </ol>
          <p class="rx-small">Prazos contados a partir do recebimento dos materiais.</p>
          ${footer(r, true)}
        </section>`
      : ''}

    ${r.views.length
      ? html`<section class="rx-page">
          <h2 class="rx-h rx-h--sm">Como ${w.seu_lugar} <mark>passa a ser ${w.visto}</mark></h2>
          <p class="rx-legend"><span>hoje</span><span class="rx-legend__after">› com a MaweCreate</span></p>
          <div class="rx-views">${r.views.map((v) => html`<div class="rx-view"><p class="rx-view__today">"${v.today}"</p><p class="rx-view__after"><span>›</span> "${v.after}"</p></div>`)}</div>
          ${footer(r, true)}
        </section>`
      : ''}

    <section class="rx-page rx-page--dark">
      <span class="rx-ring rx-ring--end" aria-hidden="true"></span>
      <div class="rx-end">
        <h2 class="rx-h rx-h--end">${w.O_lugar} que passa <mark>segurança</mark> é ${w.escolhido}.</h2>
        <p>Antes de ${w.acao}, todo cliente pesquisa e compara. Quando encontra ${w.um_lugar} que mostra quem é, responde o que ele quer saber e cuida de quem já passou por lá, a dúvida dá lugar à confiança.</p>
        <p>E é a confiança que faz ele escolher você.</p>
      </div>
      <div class="rx-next">
        <p><b>Próximo passo:</b> se fizer sentido para você, marcamos uma conversa rápida para mostrar como isso ficaria ${w.no_seu_lugar}, na prática.</p>
        <div class="rx-next__sign">${symbol(44)}<span>MaweCreate<br />Sua marca merece ir além.</span></div>
      </div>
    </section>
  `;
}

function printRaiox(opp: Opportunity): void {
  const r = raioxReport(opp, raioxOf(opp, new Date()), today());
  let root = document.getElementById('print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-root';
    document.body.append(root);
  }
  root.innerHTML = html`<div class="rx-print">${raioxPages(r)}</div>`.value;
  const previousTitle = document.title;
  document.title = `Raio-x digital - ${r.name}`;
  document.body.classList.add('is-printing', 'is-printing-rx');
  const finish = () => {
    document.title = previousTitle;
    document.body.classList.remove('is-printing', 'is-printing-rx');
    if (root) root.innerHTML = '';
    window.removeEventListener('afterprint', finish);
  };
  window.addEventListener('afterprint', finish);
  // Espera as fontes da marca antes de abrir a impressão.
  void document.fonts.ready.then(() => window.print());
}

// ---------------------------------------------------------------- Tela

function statusButtons(opp: Opportunity, key: string, current: RaioxStatus | null, edit: boolean): SafeHtml {
  return html`<div class="rx-choice" role="group" aria-label="Situação">
    ${(['tem', 'incompleto', 'nao_tem'] as RaioxStatus[]).map(
      (s) => html`<button type="button" class="${cx('rx-choice__btn', `rx-choice__btn--${s}`, current === s && 'is-active')}" aria-pressed="${current === s ? 'true' : 'false'}"
        data-action="raiox:status" data-id="${opp.id}" data-key="${key}" data-value="${current === s ? '' : s}" ${edit ? '' : 'disabled'}>${STATUS_LABEL[s]}</button>`,
    )}
  </div>`;
}

function checklist(opp: Opportunity, edit: boolean): SafeHtml {
  const r = raioxOf(opp, new Date());
  return html`<ol class="rx-check">
    ${RAIOX_POINTS.map((p, i) => {
      const point = r.points[p.key];
      const options = point.status && point.status !== 'tem' ? p.suggestions[point.status] : [];
      return html`<li class="rx-check__item">
        <div class="rx-check__head">
          <span class="rx-check__n">${i + 1}</span>
          <div><strong>${p.label}</strong><p class="muted small">${p.question}</p></div>
          ${statusButtons(opp, p.key, point.status, edit)}
        </div>
        ${point.status && point.status !== 'tem'
          ? html`<div class="rx-check__note">
              <label class="visually-hidden" for="rx-note-${p.key}">O que vocês viram</label>
              <input id="rx-note-${p.key}" class="input" value="${point.note}" placeholder="O que vocês viram, em uma frase" data-change="raiox:note" data-id="${opp.id}" data-key="${p.key}" ${edit ? '' : 'disabled'} />
              <div class="rx-check__chips">${options.map(
                (o) => html`<button type="button" class="chip" data-action="raiox:use" data-id="${opp.id}" data-key="${p.key}" data-text="${o}" ${edit ? '' : 'disabled'}>${o}</button>`,
              )}</div>
            </div>`
          : ''}
      </li>`;
    })}
  </ol>`;
}

function suggestionList(opp: Opportunity, kind: 'pains' | 'steps' | 'views', edit: boolean): SafeHtml {
  const r = raioxOf(opp, new Date());
  const type = businessType(r.businessType);
  const list = suggestions(r)[kind];
  if (!list.length) return html`<p class="muted small">Aparece aqui quando algum ponto estiver como "Incompleto" ou "Não tem".</p>`;
  const max = MAX[kind];
  const chosen = list.filter((s) => s.included).length;
  return html`${chosen > max ? html`<p class="muted small rx-pick__note">Vão no PDF ${kind === 'steps' ? 'os' : 'as'} ${max} primeir${kind === 'steps' ? 'os' : 'as'} marcad${kind === 'steps' ? 'os' : 'as'}, para a letra continuar grande. Desmarquem o que pesa menos para esse cliente.</p>` : ''}<ul class="rx-pick">
    ${list.map((s, i) => {
      const t = suggestionText(s.id, type);
      return html`<li><label class="check-row">
        <input type="checkbox" ${s.included ? 'checked' : ''} data-change="raiox:toggle" data-id="${opp.id}" data-item="${s.id}" ${edit ? '' : 'disabled'} />
        <span><strong>${t.title}</strong>${kind === 'steps' && i === 0 && s.included ? html` <span class="badge badge--accent">comece por aqui</span>` : ''}<small>${t.text}</small></span>
      </label></li>`;
    })}
  </ul>`;
}

export function renderRaiox(opp: Opportunity): SafeHtml {
  const edit = allowed('commercial:edit');
  const r = raioxOf(opp, new Date());
  const missing = raioxMissing(r);
  const report = raioxReport(opp, r, today());
  const done = answeredCount(r);
  return html`
    ${pageHeader({
      title: `Raio-x · ${opp.company}`,
      back: { href: `#/comercial/${opp.id}`, label: opp.company },
      subtitle: html`${done} de ${RAIOX_POINTS.length} pontos marcados${r.sentAt ? html` · <span class="badge badge--success">enviado em ${formatShortDate(r.sentAt)}</span>` : ''}`,
      actions: html`
        ${button({ label: 'Copiar mensagem de abordagem', action: 'raiox:copy', icon: 'copy', data: { id: opp.id } })}
        ${button({ label: 'Baixar PDF', action: 'raiox:pdf', icon: 'download', variant: 'primary', data: { id: opp.id } })}`,
    })}
    <p class="section-intro">Olhem o Google, o Instagram e o site do lead e marquem cada ponto. Os textos do PDF se montam sozinhos a partir do checklist, já com as palavras do tipo de negócio. Antes de mandar o PDF, mandem a mensagem de abordagem pedindo permissão.</p>

    <div class="detail-grid">
      <div class="detail-grid__main">
        ${panel({
          title: 'Dados da capa',
          icon: 'file',
          body: html`<form class="form" data-form="raiox:info" data-id="${opp.id}">
            <div class="form-grid">
              ${textField({ name: 'displayName', label: 'Nome em destaque no PDF', value: r.displayName, required: true, hint: 'Ex.: Dra. Michele ou Clínica Bella.' })}
              ${selectField({ name: 'businessType', label: 'Tipo de negócio', value: r.businessType, options: BUSINESS_TYPES.map((b) => ({ value: b.id, label: b.label })), hint: 'Muda as palavras dos textos ("a clínica", "o restaurante").' })}
              ${textField({ name: 'city', label: 'Cidade', value: r.city, placeholder: 'Ex.: Brusque, SC' })}
            </div>
            ${edit ? html`<div class="form-actions"><span></span><div class="form-actions__main"><button class="btn btn--secondary" type="submit">Salvar dados da capa</button></div></div>` : ''}
          </form>`,
        })}
        ${panel({ title: 'Checklist', icon: 'list', count: done, body: checklist(opp, edit) })}
        ${panel({ title: 'Dores que vão no PDF', icon: 'alert', body: suggestionList(opp, 'pains', edit) })}
        ${panel({ title: 'Passos', icon: 'route', body: suggestionList(opp, 'steps', edit) })}
        ${panel({ title: 'Frases "hoje e com a MaweCreate"', icon: 'chat', body: suggestionList(opp, 'views', edit) })}
      </div>
      <aside class="detail-grid__side">
        ${panel({
          title: 'PDF',
          icon: 'download',
          body: html`
            ${missing.length ? notice({ tone: 'warning', title: 'Antes de baixar', text: missing.join(' ') }) : notice({ title: `${problemKeys(r).length} pontos para destravar`, text: 'Tudo pronto para baixar. Confiram a prévia abaixo.' })}
            <div class="rx-actions">
              ${button({ label: 'Baixar PDF', action: 'raiox:pdf', icon: 'download', variant: 'primary', data: { id: opp.id } })}
              ${button({ label: 'Copiar mensagem de abordagem', action: 'raiox:copy', icon: 'copy', data: { id: opp.id } })}
              ${edit ? button({ label: r.sentAt ? 'Enviado de novo hoje' : 'Marcar como enviado', action: 'raiox:sent', icon: 'send', variant: 'ghost', data: { id: opp.id } }) : ''}
            </div>
            <p class="muted small">"Baixar PDF" abre a impressão: escolham "Salvar como PDF" no destino.</p>
          `,
        })}
        <div class="panel rx-preview-panel">
          <p class="rx-preview-panel__title">Prévia</p>
          <div class="rx-preview">${raioxPages(report)}</div>
        </div>
      </aside>
    </div>
  `;
}

// ---------------------------------------------------------------- Ações

function opp(el: HTMLElement): Opportunity {
  const found = findOpportunity(store().data, el.dataset.id!);
  if (!found) throw new Error('Oportunidade não encontrada. Atualize a página e tente de novo.');
  return found;
}

registerActions({
  'raiox:status': async (el) => {
    requirePermission('commercial:edit');
    const value = (el.dataset.value || null) as RaioxStatus | null;
    await store().apply((draft, ctx) => setRaioxStatus(draft, el.dataset.id!, el.dataset.key!, value, ctx));
  },
  'raiox:note': async (el) => {
    requirePermission('commercial:edit');
    const value = (el as HTMLInputElement).value;
    await store().apply((draft, ctx) => setRaioxNote(draft, el.dataset.id!, el.dataset.key!, value, ctx));
  },
  'raiox:use': async (el) => {
    requirePermission('commercial:edit');
    await store().apply((draft, ctx) => setRaioxNote(draft, el.dataset.id!, el.dataset.key!, el.dataset.text ?? '', ctx));
  },
  'raiox:toggle': async (el) => {
    requirePermission('commercial:edit');
    const include = (el as HTMLInputElement).checked;
    await store().apply((draft, ctx) => toggleRaioxItem(draft, el.dataset.id!, el.dataset.item!, include, ctx));
  },
  'raiox:pdf': (el) => {
    const o = opp(el);
    const missing = raioxMissing(raioxOf(o, new Date()));
    if (missing.length) toast(missing[0], 'info');
    printRaiox(o);
  },
  'raiox:copy': async (el) => {
    const o = opp(el);
    try {
      await navigator.clipboard.writeText(approachMessage(o, raioxOf(o, new Date())));
      toast('Mensagem copiada. Mande antes do PDF, pedindo permissão.');
    } catch {
      toast('Não foi possível copiar automaticamente.', 'error');
    }
  },
  'raiox:sent': async (el) => {
    requirePermission('commercial:edit');
    await store().apply((draft, ctx) => markRaioxSent(draft, el.dataset.id!, ctx, today()));
    toast('Envio registrado no histórico do lead.');
  },
});

registerForms({
  'raiox:info': async (form, values) => {
    requirePermission('commercial:edit');
    await store().apply((draft, ctx) =>
      setRaioxInfo(draft, form.dataset.id!, { displayName: values.text('displayName'), businessType: values.text('businessType'), city: values.text('city') }, ctx),
    );
    toast('Dados da capa salvos.');
  },
});

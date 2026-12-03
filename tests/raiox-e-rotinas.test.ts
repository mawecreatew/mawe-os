/** Raio-x digital do lead e rotinas do mês (dez/2026). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyData } from '../src/data/seed.ts';
import { todayFocus } from '../src/domain/insights.ts';
import { deleteRoutine, routinesDue, saveRoutine, setRoutineDone } from '../src/domain/monthly.ts';
import { fillDefaults as normalizeData } from '../src/domain/normalize.ts';
import { createOpportunity, type ActionContext } from '../src/domain/operations.ts';
import {
  MAX,
  approachMessage,
  guessBusinessType,
  markRaioxSent,
  raioxMissing,
  raioxOf,
  raioxReport,
  setRaioxInfo,
  setRaioxStatus,
  suggestions,
  toggleRaioxItem,
} from '../src/domain/raiox.ts';

const NOW = new Date(2026, 11, 3, 10, 0); // 03/12/2026
const ctx: ActionContext = { userId: 'maria', now: NOW };

function lead() {
  const data = createEmptyData(NOW);
  const stage = data.pipelineStages[0].id;
  const opp = createOpportunity(
    data,
    { contactName: 'Michele Prado', company: 'Clínica Bella', segment: 'Clínica de estética', source: 'Google Maps', contact: {}, stage, estimatedValue: null, nextAction: '', followUpDate: null, ownerIds: ['maria'], notes: '' },
    ctx,
  );
  return { data, opp };
}

describe('raio-x digital', () => {
  it('adivinha o tipo de negócio pelo segmento', () => {
    assert.equal(guessBusinessType('Clínica de estética'), 'clinica');
    assert.equal(guessBusinessType('Hamburgueria artesanal'), 'restaurante');
    assert.equal(guessBusinessType('Cafeteria'), 'restaurante');
    assert.equal(guessBusinessType('Qualquer coisa'), 'empresa');
  });

  it('monta dores, passos e frases a partir do checklist', () => {
    const { data, opp } = lead();
    assert.ok(raioxMissing(raioxOf(opp, NOW)).length, 'sem checklist ainda não está pronto');
    for (const key of ['site', 'agendamento', 'avaliacoes']) setRaioxStatus(data, opp.id, key, 'nao_tem', ctx);
    for (const key of ['google', 'instagram']) setRaioxStatus(data, opp.id, key, 'incompleto', ctx);
    setRaioxStatus(data, opp.id, 'whatsapp', 'tem', ctx);
    const r = raioxOf(data.opportunities[0], NOW);
    assert.deepEqual(raioxMissing(r), []);

    const report = raioxReport(data.opportunities[0], r, '2026-12-03');
    assert.equal(report.open, 5);
    assert.equal(report.rows[0].status, 'nao_tem', 'o que não tem aparece primeiro');
    assert.equal(report.rows.at(-1)?.status, 'tem');
    assert.equal(report.steps[0].title, 'Site profissional', 'o site é o primeiro passo');
    assert.ok(report.pains.length <= MAX.pains && report.steps.length <= MAX.steps && report.views.length <= MAX.views);
    assert.match(report.w.O_lugar, /^A clínica$/);
    assert.ok(!report.pains.some((p) => /WhatsApp/.test(p.title) && /responde primeiro/.test(p.title)), 'WhatsApp está ok: sem dor de WhatsApp');
  });

  it('respeita o que a equipe tira do PDF e muda as palavras pelo tipo de negócio', () => {
    const { data, opp } = lead();
    setRaioxStatus(data, opp.id, 'site', 'nao_tem', ctx);
    const first = suggestions(raioxOf(data.opportunities[0], NOW)).pains[0];
    toggleRaioxItem(data, opp.id, first.id, false, ctx);
    assert.equal(suggestions(raioxOf(data.opportunities[0], NOW)).pains.find((p) => p.id === first.id)?.included, false);

    setRaioxInfo(data, opp.id, { businessType: 'restaurante', displayName: 'Brasa Bruta', city: 'Brusque, SC' }, ctx);
    const report = raioxReport(data.opportunities[0], raioxOf(data.opportunities[0], NOW), '2026-12-03');
    assert.equal(report.name, 'Brasa Bruta');
    assert.equal(report.w.no_seu_lugar, 'no seu restaurante');
    assert.match(approachMessage(data.opportunities[0], raioxOf(data.opportunities[0], NOW)), /^Oi, Michele! .*o restaurante/);
  });

  it('registra o envio no histórico do lead', () => {
    const { data, opp } = lead();
    markRaioxSent(data, opp.id, ctx, '2026-12-03');
    assert.equal(data.opportunities[0].raiox?.sentAt, '2026-12-03');
    assert.match(data.opportunities[0].history.at(-1)?.text ?? '', /Raio-x/);
  });
});

describe('rotinas do mês', () => {
  it('aparece no dia 1 e no último dia, até ser marcada como feita', () => {
    const data = createEmptyData(NOW);
    const early = new Date(2026, 10, 10, 9, 0);
    const relatorio = saveRoutine(data, null, { title: 'Enviar o relatório do site', when: 'inicio', clientId: null, ownerIds: [], howTo: '' }, { userId: 'maria', now: early });
    const fechamento = saveRoutine(data, null, { title: 'Fechar o mês', when: 'fim', clientId: null, ownerIds: ['maria'], howTo: '' }, { userId: 'maria', now: early });

    const due = routinesDue(data, '2026-12-03');
    assert.deepEqual(
      due.map((d) => `${d.routine.title}:${d.month}`).sort(),
      ['Enviar o relatório do site:2026-12', 'Fechar o mês:2026-11'],
      'o dia 1 de dezembro e o fim de novembro estão pendentes; o fim de dezembro ainda não chegou',
    );
    assert.ok(due.every((d) => d.overdue));
    assert.ok(todayFocus(data, '2026-12-03', { finance: true }).some((i) => i.kind === 'routine' && i.routine?.id === relatorio.id));

    setRoutineDone(data, relatorio.id, '2026-12', true, ctx);
    setRoutineDone(data, fechamento.id, '2026-11', true, ctx);
    assert.equal(routinesDue(data, '2026-12-03').length, 0);
    assert.equal(routinesDue(data, '2026-12-31').length, 1, 'no último dia de dezembro o fechamento volta');

    deleteRoutine(data, fechamento.id);
    assert.equal(data.monthlyRoutines?.length, 1);
    assert.ok(!Object.keys(data.monthlyDone ?? {}).some((k) => k.startsWith(fechamento.id)));
  });

  it('rotina criada no meio do mês já vale para o mês atual', () => {
    const data = createEmptyData(NOW);
    saveRoutine(data, null, { title: 'Relatório do Google', when: 'inicio', clientId: null, ownerIds: [], howTo: '' }, ctx);
    assert.deepEqual(routinesDue(data, '2026-12-03').map((d) => d.month), ['2026-12']);
  });
});

describe('processos', () => {
  it('a etapa do raio-x entra uma vez só na área de Prospecção', () => {
    const data = createEmptyData(NOW);
    data.processes = [{ id: 'p1', area: '01. Prospecção', order: 1, title: 'Google Maps', goal: '', owner: 'Maria', duration: '', steps: [], tips: '', stageName: null, authorId: 'maria', updatedAt: NOW.toISOString() }];
    data.meta.migrations = (data.meta.migrations ?? []).filter((m) => m !== '2026-12-raiox');
    const once = normalizeData(structuredClone(data));
    const step = once.processes?.find((p) => p.id === 'proc_prosp_raiox');
    assert.equal(step?.area, '01. Prospecção');
    assert.equal(step?.order, 2);
    const twice = normalizeData(structuredClone(once));
    assert.equal(twice.processes?.filter((p) => p.id === 'proc_prosp_raiox').length, 1);
  });
});

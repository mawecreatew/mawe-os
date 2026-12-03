/**
 * Raio-x digital do lead: um checklist do que o negócio tem (ou não) na
 * internet, que vira um PDF curto, com o nome do cliente, para a abordagem.
 *
 * A equipe só marca cada ponto e escreve o que viu. As dores, os passos e as
 * frases do "hoje e com a MaweCreate" saem daqui, já adaptados ao tipo de
 * negócio ("a clínica", "o restaurante"). Funções puras, testáveis.
 */
import type { ISODate } from '../core/dates.ts';
import type { ActionContext } from './operations.ts';
import type { AppData, ID, Opportunity, Raiox, RaioxStatus } from './types.ts';
import { createId } from '../core/id.ts';

// ---------------------------------------------------------------- Tipos de negócio

export interface BusinessType {
  id: string;
  label: string;
  /** Palavra usada nos textos ("clínica"). */
  noun: string;
  feminine: boolean;
  /** O que o cliente faz no fim ("agendar", "pedir", "comprar"). */
  action: string;
  /** Como fica depois de feito ("meu horário marcado"). */
  done: string;
}

export const BUSINESS_TYPES: BusinessType[] = [
  { id: 'clinica', label: 'Clínica', noun: 'clínica', feminine: true, action: 'agendar', done: 'meu horário marcado' },
  { id: 'consultorio', label: 'Consultório', noun: 'consultório', feminine: false, action: 'agendar', done: 'minha consulta marcada' },
  { id: 'salao', label: 'Salão de beleza ou barbearia', noun: 'salão', feminine: false, action: 'agendar', done: 'meu horário marcado' },
  { id: 'estudio', label: 'Estúdio', noun: 'estúdio', feminine: false, action: 'agendar', done: 'meu horário marcado' },
  { id: 'academia', label: 'Academia', noun: 'academia', feminine: true, action: 'começar', done: 'minha aula experimental marcada' },
  { id: 'restaurante', label: 'Restaurante, hamburgueria ou pizzaria', noun: 'restaurante', feminine: false, action: 'pedir', done: 'meu pedido feito' },
  { id: 'confeitaria', label: 'Confeitaria ou salgados', noun: 'confeitaria', feminine: true, action: 'encomendar', done: 'minha encomenda feita' },
  { id: 'loja', label: 'Loja', noun: 'loja', feminine: true, action: 'comprar', done: 'minha compra encaminhada' },
  { id: 'petshop', label: 'Pet shop ou veterinária', noun: 'pet shop', feminine: false, action: 'agendar', done: 'o horário do meu pet marcado' },
  { id: 'oficina', label: 'Estética automotiva ou oficina', noun: 'oficina', feminine: true, action: 'agendar', done: 'meu horário marcado' },
  { id: 'escritorio', label: 'Escritório (advocacia, contabilidade...)', noun: 'escritório', feminine: false, action: 'contratar', done: 'meu contato enviado' },
  { id: 'empresa', label: 'Outro tipo de empresa', noun: 'empresa', feminine: true, action: 'contratar', done: 'meu contato enviado' },
];

export function businessType(id: string | undefined): BusinessType {
  return BUSINESS_TYPES.find((b) => b.id === id) ?? BUSINESS_TYPES[BUSINESS_TYPES.length - 1];
}

/** Palavras prontas para os textos, com o artigo certo. */
export function words(type: BusinessType): Record<string, string> {
  const f = type.feminine;
  const n = type.noun;
  return {
    lugar: n,
    o_lugar: `${f ? 'a' : 'o'} ${n}`,
    O_lugar: `${f ? 'A' : 'O'} ${n}`,
    um_lugar: `${f ? 'uma' : 'um'} ${n}`,
    seu_lugar: `${f ? 'sua' : 'seu'} ${n}`,
    no_seu_lugar: `${f ? 'na sua' : 'no seu'} ${n}`,
    Na_sua: `${f ? 'Na sua' : 'No seu'} ${n}`,
    outro_lugar: `${f ? 'outra' : 'outro'} ${n}`,
    escolhido: f ? 'a escolhida' : 'o escolhido',
    visto: f ? 'vista' : 'visto',
    acao: type.action,
    feito: type.done,
  };
}

export function fill(text: string, w: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => w[key] ?? all);
}

// ---------------------------------------------------------------- Pontos do checklist

export interface RaioxPointDef {
  key: string;
  label: string;
  /** Pergunta que a equipe responde olhando o perfil do lead. */
  question: string;
  /** Frases prontas para clicar, por situação. */
  suggestions: Record<Exclude<RaioxStatus, 'tem'>, string[]>;
}

export const RAIOX_POINTS: RaioxPointDef[] = [
  {
    key: 'site',
    label: 'Site',
    question: 'Tem um site próprio, que funciona bem no celular?',
    suggestions: {
      nao_tem: ['Quem pesquisa o nome não encontra um site para conhecer o trabalho.', 'O único endereço na internet é o Instagram.'],
      incompleto: ['O site existe, mas está desatualizado e é difícil de usar no celular.', 'O site não tem um botão claro para chamar no WhatsApp.'],
    },
  },
  {
    key: 'agendamento',
    label: 'Agendamento ou pedidos',
    question: 'O cliente consegue agendar, pedir ou fazer orçamento sem esperar resposta?',
    suggestions: {
      nao_tem: ['Tudo é combinado por mensagem, um cliente de cada vez.', 'Não tem cardápio, catálogo ou agenda que o cliente consiga ver sozinho.'],
      incompleto: ['Tem um link de agendamento, mas ele fica escondido.', 'O cardápio é uma foto difícil de ler no celular.'],
    },
  },
  {
    key: 'google',
    label: 'Google',
    question: 'Aparece no Google e no Maps com perfil completo?',
    suggestions: {
      nao_tem: ['Não aparece no Google nem no Maps quando alguém pesquisa por perto.', 'Não tem perfil da empresa no Google.'],
      incompleto: ['O perfil existe, mas tem fotos antigas e não tem site ligado.', 'Faltam horário, fotos e a categoria certa no perfil.'],
    },
  },
  {
    key: 'avaliacoes',
    label: 'Avaliações',
    question: 'Tem avaliações no Google e elas são respondidas?',
    suggestions: {
      nao_tem: ['Ainda não tem nenhuma avaliação no Google.', 'Tem poucas avaliações para quem não conhece confiar.'],
      incompleto: ['Tem avaliações, mas nenhuma foi respondida.', 'Só algumas avaliações foram respondidas.'],
    },
  },
  {
    key: 'instagram',
    label: 'Instagram',
    question: 'O Instagram mostra o trabalho de um jeito organizado?',
    suggestions: {
      nao_tem: ['Não tem Instagram do negócio.', 'O Instagram está parado há meses.'],
      incompleto: ['A bio é boa, mas faltam destaques e os posts são espaçados.', 'Os melhores trabalhos ficam perdidos no meio do feed.'],
    },
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    question: 'O WhatsApp tem mensagem automática e catálogo?',
    suggestions: {
      nao_tem: ['Não tem mensagem automática nem catálogo de serviços.', 'Quem chama fora do horário fica sem resposta nenhuma.'],
      incompleto: ['Tem mensagem automática, mas não tem catálogo com os serviços.', 'O catálogo existe, mas está sem preços e sem fotos.'],
    },
  },
];

/** Ordem em que os passos aparecem: o que traz cliente primeiro. */
const STEP_ORDER = ['site', 'google', 'agendamento', 'whatsapp', 'avaliacoes', 'instagram'];

// ---------------------------------------------------------------- Biblioteca de textos

interface Pain { id: string; point: string; title: string; text: string }
interface Step { id: string; point: string; title: string; text: string; here: string; deadline: string }
interface View { id: string; point: string; today: string; after: string }

const PAINS: Pain[] = [
  { id: 'dor_site_indicacao', point: 'site', title: 'A indicação esfria na pesquisa', text: 'Alguém indica {o_lugar}, a pessoa procura o seu nome e não encontra nada que confirme.' },
  { id: 'dor_site_vitrine', point: 'site', title: 'A sua vitrine depende de uma rede social', text: 'Se o Instagram muda ou a conta cai, todo o seu trabalho some junto.' },
  { id: 'dor_ag_central', point: 'agendamento', title: 'Você vira a central de dúvidas', text: 'Preço, horário, como funciona: tudo respondido por você, uma mensagem por vez.' },
  { id: 'dor_ag_noite', point: 'agendamento', title: 'Fora do horário, ninguém atende', text: 'Depois do expediente, ninguém apresenta o seu trabalho nem ajuda o cliente a {acao}.' },
  { id: 'dor_g_perto', point: 'google', title: 'Quem procura perto não te encontra', text: 'O cliente pesquisa no Google e no Maps e só aparecem os concorrentes.' },
  { id: 'dor_g_fechado', point: 'google', title: 'Perfil desatualizado parece fechado', text: 'Fotos antigas e informações faltando passam a impressão de que {o_lugar} nem existe mais.' },
  { id: 'dor_av_elogio', point: 'avaliacoes', title: 'Elogio sem resposta pesa', text: 'Quem lê avaliações ignoradas entende que ninguém está cuidando.' },
  { id: 'dor_av_prova', point: 'avaliacoes', title: 'Sem prova, sobra a dúvida', text: 'Sem avaliações, quem não te conhece não tem como saber se outras pessoas confiam em você.' },
  { id: 'dor_ig_feed', point: 'instagram', title: 'O seu melhor trabalho some no feed', text: 'Os resultados ficam enterrados entre posts e stories antigos.' },
  { id: 'dor_ig_preco', point: 'instagram', title: 'Sem diferencial à vista, sobra o preço', text: 'Sem mostrar o que você faz de diferente, o cliente só compara o valor.' },
  { id: 'dor_wa_rapido', point: 'whatsapp', title: 'Quem responde primeiro, fecha', text: 'O cliente chama vários lugares ao mesmo tempo e fica com quem responde mais rápido.' },
  { id: 'dor_wa_perdido', point: 'whatsapp', title: 'Mensagem sem resposta vira cliente perdido', text: 'Quem chama fora do horário e não recebe nada vai procurar {outro_lugar}.' },
];

const STEPS: Step[] = [
  { id: 'passo_site', point: 'site', title: 'Site profissional', text: 'Uma página que apresenta {o_lugar} e leva o cliente direto ao WhatsApp.', here: 'O cliente encontra tudo o que precisa saber e chama você já decidido, sem você repetir tudo no WhatsApp.', deadline: '5 a 7 dias úteis' },
  { id: 'passo_google', point: 'google', title: 'Perfil no Google completo', text: 'Fotos atuais, horário, categoria certa e o site ligado ao perfil.', here: 'Quem pesquisa por perto encontra você com fotos, horário e avaliações, pronto para chamar.', deadline: 'até 7 dias' },
  { id: 'passo_agendamento', point: 'agendamento', title: 'Agendamento ou pedidos pelo site', text: 'O cliente escolhe o que quer e já chega com tudo pronto na sua mensagem.', here: 'Mesmo fora do horário, o cliente consegue {acao} sem esperar você responder.', deadline: 'junto com o site' },
  { id: 'passo_whatsapp', point: 'whatsapp', title: 'WhatsApp organizado', text: 'Mensagem automática para quem chama fora do horário e catálogo com os serviços.', here: 'Ninguém fica sem resposta, e as dúvidas mais comuns já chegam respondidas.', deadline: 'junto com o site' },
  { id: 'passo_avaliacoes', point: 'avaliacoes', title: 'Avaliações respondidas', text: 'Cada avaliação respondida, mostrando cuidado para quem ainda vai escolher.', here: 'Quem lê as avaliações vê que existe alguém cuidando de cada cliente.', deadline: 'todo mês' },
  { id: 'passo_instagram', point: 'instagram', title: 'Instagram organizado', text: 'Bio clara, destaques e posts que mostram o seu trabalho e o seu diferencial.', here: 'Quem chega ao perfil entende em segundos o que você faz e por que escolher você.', deadline: 'até 10 dias' },
];

const VIEWS: View[] = [
  { id: 'frase_site', point: 'site', today: 'Vou olhar {outro_lugar}, aqui não tem muita informação.', after: 'Encontrei tudo o que queria saber. Vou {acao}.' },
  { id: 'frase_agendamento', point: 'agendamento', today: 'Mandei mensagem à noite e fiquei sem saber nada.', after: 'Mesmo à noite, consegui ver tudo e já deixei {feito}.' },
  { id: 'frase_google', point: 'google', today: 'Nunca tinha ouvido falar desse lugar.', after: 'Achei pesquisando no Google, perto de casa.' },
  { id: 'frase_avaliacoes', point: 'avaliacoes', today: 'Ninguém responde as avaliações. Será confiável?', after: 'Respondem todo mundo. Dá para ver o cuidado.' },
  { id: 'frase_instagram', point: 'instagram', today: 'Não sei se o resultado é bom.', after: 'Vi o trabalho de perto e era exatamente o que eu queria.' },
  { id: 'frase_whatsapp', point: 'whatsapp', today: 'Vou ter que perguntar quanto custa.', after: 'Já sei como funciona e quanto tempo leva.' },
];

// ---------------------------------------------------------------- Leitura

export function emptyRaiox(opp: Pick<Opportunity, 'company' | 'segment'>, now: Date): Raiox {
  return {
    businessType: guessBusinessType(`${opp.segment} ${opp.company}`),
    displayName: opp.company,
    city: '',
    points: Object.fromEntries(RAIOX_POINTS.map((p) => [p.key, { status: null, note: '' }])),
    excluded: [],
    updatedAt: now.toISOString(),
    sentAt: null,
  };
}

/** Tipo de negócio provável a partir do segmento cadastrado no lead. */
export function guessBusinessType(text: string): string {
  const t = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const rules: Array<[string, RegExp]> = [
    ['clinica', /clinic|estetic|odonto|dentist|fisio|nutri|massote|psico/],
    ['salao', /salao|barbear|cabel|beleza|manicure|unha/],
    ['academia', /academ|crossfit|pilates|treino/],
    ['restaurante', /restaur|hamburg|pizz|lanch|burger|marmit|bar\b|comida|cafe|bistro|sorvet|acai/],
    ['confeitaria', /confeit|doce|bolo|salgad|padari/],
    ['petshop', /pet|veterin|banho e tosa/],
    ['oficina', /oficin|automotiv|lava|carro/],
    ['escritorio', /advoc|contab|escritor|imobili/],
    ['loja', /loja|moda|roupa|boutique|store/],
    ['estudio', /estudio|tatu|fotograf/],
    ['consultorio', /consultor|medic/],
  ];
  return rules.find(([, re]) => re.test(t))?.[0] ?? 'empresa';
}

export function raioxOf(opp: Opportunity, now: Date): Raiox {
  const base = emptyRaiox(opp, now);
  if (!opp.raiox) return base;
  return { ...base, ...opp.raiox, points: { ...base.points, ...opp.raiox.points }, excluded: opp.raiox.excluded ?? [] };
}

/** Pontos já marcados (com situação escolhida). */
export function answeredCount(r: Raiox): number {
  return RAIOX_POINTS.filter((p) => r.points[p.key]?.status).length;
}

/** Pontos que pedem melhoria (incompletos ou que não existem). */
export function problemKeys(r: Raiox): string[] {
  return RAIOX_POINTS.filter((p) => {
    const s = r.points[p.key]?.status;
    return s === 'nao_tem' || s === 'incompleto';
  }).map((p) => p.key);
}

export interface Suggestion { id: string; point: string; included: boolean }

/** Dores, passos e frases sugeridos para os pontos com problema (e se estão no PDF). */
export function suggestions(r: Raiox): { pains: Suggestion[]; steps: Suggestion[]; views: Suggestion[] } {
  const bad = new Set(problemKeys(r));
  const mark = <T extends { id: string; point: string }>(list: T[]) =>
    list.filter((x) => bad.has(x.point)).map((x) => ({ id: x.id, point: x.point, included: !r.excluded.includes(x.id) }));
  const steps = mark(STEPS).sort((a, b) => STEP_ORDER.indexOf(a.point) - STEP_ORDER.indexOf(b.point));
  return { pains: mark(PAINS), steps, views: mark(VIEWS) };
}

// ---------------------------------------------------------------- Relatório pronto (vai para o PDF)

/** Quantos itens cabem em cada página do PDF sem apertar a letra. */
export const MAX = { pains: 8, steps: 4, views: 6 } as const;

export interface RaioxReport {
  name: string;
  segment: string;
  city: string;
  date: ISODate;
  type: BusinessType;
  w: Record<string, string>;
  rows: Array<{ label: string; status: RaioxStatus; note: string }>;
  open: number;
  pains: Array<{ title: string; text: string }>;
  steps: Array<{ title: string; text: string; here: string; deadline: string }>;
  views: Array<{ today: string; after: string }>;
}

export function raioxReport(opp: Opportunity, raiox: Raiox, date: ISODate): RaioxReport {
  const type = businessType(raiox.businessType);
  const w = words(type);
  const keep = (id: string) => !raiox.excluded.includes(id);
  const bad = new Set(problemKeys(raiox));
  const statusWeight: Record<RaioxStatus, number> = { nao_tem: 0, incompleto: 1, tem: 2 };
  const rows = RAIOX_POINTS.filter((p) => raiox.points[p.key]?.status)
    .map((p) => {
      const point = raiox.points[p.key];
      const fallback = point.status === 'tem' ? 'Está funcionando bem.' : p.suggestions[point.status as Exclude<RaioxStatus, 'tem'>][0];
      return { label: p.label, status: point.status as RaioxStatus, note: fill(point.note.trim() || fallback, w) };
    })
    .sort((a, b) => statusWeight[a.status] - statusWeight[b.status]);
  const steps = STEPS.filter((s) => bad.has(s.point) && keep(s.id))
    .sort((a, b) => STEP_ORDER.indexOf(a.point) - STEP_ORDER.indexOf(b.point))
    .slice(0, MAX.steps)
    .map((s) => ({ title: s.title, text: fill(s.text, w), here: fill(s.here, w), deadline: s.deadline }));
  return {
    name: raiox.displayName.trim() || opp.company,
    segment: opp.segment,
    city: raiox.city.trim(),
    date,
    type,
    w,
    rows,
    open: bad.size,
    pains: PAINS.filter((p) => bad.has(p.point) && keep(p.id)).slice(0, MAX.pains).map((p) => ({ title: p.title, text: fill(p.text, w) })),
    steps,
    views: VIEWS.filter((v) => bad.has(v.point) && keep(v.id)).slice(0, MAX.views).map((v) => ({ today: fill(v.today, w), after: fill(v.after, w) })),
  };
}

/** O que falta para o PDF fazer sentido (vazio = pronto). */
export function raioxMissing(r: Raiox): string[] {
  const missing: string[] = [];
  if (answeredCount(r) < RAIOX_POINTS.length) missing.push(`Marque a situação dos ${RAIOX_POINTS.length} pontos do checklist.`);
  if (!problemKeys(r).length && answeredCount(r) === RAIOX_POINTS.length) missing.push('Nenhum ponto precisa de melhoria. Esse lead talvez não precise do raio-x.');
  return missing;
}

/** Mensagem para pedir permissão antes de mandar o PDF. */
export function approachMessage(opp: Opportunity, raiox: Raiox): string {
  const w = words(businessType(raiox.businessType));
  const first = (opp.contactName || '').trim().split(/\s+/)[0];
  return `Oi${first ? `, ${first}` : ''}! Tudo bem? Fiz uma análise rápida de como ${w.o_lugar} aparece hoje para quem pesquisa na internet, com o que já está bom e o que está afastando clientes. São poucas páginas, leva 1 minuto para ler. Posso te mandar?`;
}

// ---------------------------------------------------------------- Alterações

function touch(draft: AppData, oppId: ID, ctx: ActionContext): Raiox {
  const opp = draft.opportunities.find((o) => o.id === oppId);
  if (!opp) throw new Error('Oportunidade não encontrada. Atualize a página e tente de novo.');
  const r = raioxOf(opp, ctx.now);
  r.updatedAt = ctx.now.toISOString();
  opp.raiox = r;
  return r;
}

export function setRaioxStatus(draft: AppData, oppId: ID, key: string, status: RaioxStatus | null, ctx: ActionContext): void {
  if (!RAIOX_POINTS.some((p) => p.key === key)) throw new Error('Ponto do raio-x desconhecido.');
  const r = touch(draft, oppId, ctx);
  r.points[key] = { ...r.points[key], status };
}

export function setRaioxNote(draft: AppData, oppId: ID, key: string, note: string, ctx: ActionContext): void {
  if (!RAIOX_POINTS.some((p) => p.key === key)) throw new Error('Ponto do raio-x desconhecido.');
  const r = touch(draft, oppId, ctx);
  r.points[key] = { ...r.points[key], note: note.trim().slice(0, 200) };
}

export function setRaioxInfo(draft: AppData, oppId: ID, input: { businessType: string; displayName: string; city: string }, ctx: ActionContext): void {
  const r = touch(draft, oppId, ctx);
  r.businessType = businessType(input.businessType).id;
  r.displayName = input.displayName.trim().slice(0, 60);
  r.city = input.city.trim().slice(0, 60);
}

export function toggleRaioxItem(draft: AppData, oppId: ID, itemId: string, include: boolean, ctx: ActionContext): void {
  const r = touch(draft, oppId, ctx);
  r.excluded = include ? r.excluded.filter((x) => x !== itemId) : [...new Set([...r.excluded, itemId])];
}

export function markRaioxSent(draft: AppData, oppId: ID, ctx: ActionContext, day: ISODate): void {
  const r = touch(draft, oppId, ctx);
  r.sentAt = day;
  const opp = draft.opportunities.find((o) => o.id === oppId)!;
  opp.history.push({ id: createId('his'), at: ctx.now.toISOString(), authorId: ctx.userId, text: 'Raio-x digital enviado.' });
}

/** Textos para a tela (com as palavras do tipo de negócio). */
export function suggestionText(id: string, type: BusinessType): { title: string; text: string } {
  const w = words(type);
  const pain = PAINS.find((p) => p.id === id);
  if (pain) return { title: pain.title, text: fill(pain.text, w) };
  const step = STEPS.find((s) => s.id === id);
  if (step) return { title: step.title, text: fill(step.text, w) };
  const view = VIEWS.find((v) => v.id === id);
  if (view) return { title: `"${fill(view.today, w)}"`, text: `"${fill(view.after, w)}"` };
  return { title: id, text: '' };
}

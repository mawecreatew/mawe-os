// Teste de navegação ponta a ponta: abre o Mawe OS num navegador real (Chromium,
// via Playwright) e executa os fluxos principais. Rode com: npm run test:e2e
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { FAKE_ANON_KEY, startFakeSupabase } from './fake-supabase.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright não encontrado. Instale com: npm install (e depois npx playwright install chromium)');
  process.exit(1);
}

async function startAppServer(port, env = {}) {
  const child = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: String(port), ...env }, stdio: 'pipe' });
  await new Promise((resolve) => child.stdout.once('data', resolve));
  return child;
}

const PORT = 5199;
const BASE = `http://127.0.0.1:${PORT}/`;
const server = await startAppServer(PORT);

// Segunda instância, com login: aponta para um Supabase simulado local.
const SUPA_PORT = 54392;
const LOGIN_PORT = 5198;
const LOGIN_BASE = `http://127.0.0.1:${LOGIN_PORT}/`;
mkdirSync('test-results', { recursive: true });
writeFileSync('test-results/config.json', JSON.stringify({ supabaseUrl: `http://127.0.0.1:${SUPA_PORT}`, supabaseAnonKey: FAKE_ANON_KEY }));
const fakeSupabase = await startFakeSupabase(SUPA_PORT);
const loginServer = await startAppServer(LOGIN_PORT, { MAWE_CONFIG_PATH: 'test-results/config.json' });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'pt-BR' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  // Os 404 esperados são das logos ainda não adicionadas em public/brand/.
  if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text());
});

let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✔ ${name}`);
  } catch (error) {
    console.error(`  ✖ ${name}\n    ${error.message}`);
    await page.screenshot({ path: 'test-results/falha.png', fullPage: true }).catch(() => {});
    throw error;
  }
}

const h1 = () => page.locator('.page-title').first().innerText();
/** Aguarda (até 5s) o título da tela ficar igual ao esperado — a troca de tela é assíncrona. */
async function expectTitle(expected) {
  const matches = (text) => (expected instanceof RegExp ? expected.test(text) : text === expected);
  const deadline = Date.now() + 5000;
  let text = '';
  while (Date.now() < deadline) {
    text = await h1().catch(() => '');
    if (matches(text)) return;
    await page.waitForTimeout(50);
  }
  assert.fail(`título esperado ${expected}, encontrado "${text}"`);
}
const go = async (hash) => {
  await page.goto(BASE + hash);
  await page.waitForSelector('.page-title');
};
const submitModal = async () => {
  await page.locator('dialog.modal button[type=submit]').click();
  await page.waitForSelector('dialog.modal', { state: 'hidden' });
};

try {
  console.log('Mawe OS — teste de navegação\n');

  await step('abre a Central da agência com saudação, arcos e Pra fazer hoje', async () => {
    await go('#/painel');
    await expectTitle('Central da agência');
    assert.match(await page.locator('.central-head__hello').innerText(), /^(Bom dia|Boa tarde|Boa noite), Maria Eduarda\./);
    assert.match(await page.locator('.env-banner').innerText(), /Protótipo local/);
    assert.ok((await page.locator('.todo').count()) > 0, 'Pra fazer hoje deveria listar itens');
    assert.equal(await page.locator('.arch').count(), 6);
    assert.match(await page.locator('.sidebar .brand__product').innerText(), /central/i);
    assert.equal(await page.locator('.rev-chart').count(), 0, 'o gráfico mudou para o Financeiro');
  });

  await step('financeiro: troca o período do gráfico e mostra o valor ao passar o mouse', async () => {
    await go('#/financeiro');
    await page.locator('.finance-hero .segmented__item', { hasText: '12 meses' }).click();
    assert.equal(await page.locator('.finance-hero .segmented__item.is-active').innerText(), '12 meses');
    await page.locator('.rev-chart__x span').first().waitFor();
    await page.locator('[data-chart-plot]').hover();
    assert.match(await page.locator('.rev-chart__tip').innerText(), /Faturamento: R\$/);
    await page.locator('.finance-hero .segmented__item', { hasText: '30 dias' }).click();
  });

  await step('navega por todas as áreas pelo menu (acesso rápido e grupos que abrem e fecham)', async () => {
    await go('#/painel');
    const sections = [
      [null, 'Planejamento da agência', 'Planejamento da agência'],
      [null, 'Bloco de notas', 'Bloco de notas'],
      [null, 'Tarefas', 'Tarefas'],
      [null, 'Chat da equipe', 'Chat da equipe'],
      ['Comercial', 'Prospecção', 'Prospecção'],
      ['Comercial', 'Propostas e contratos', 'Propostas e contratos'],
      ['Comercial', 'Mensagens prontas', 'Mensagens prontas'],
      ['Comercial', 'Relatórios', /Relatórios/],
      ['Operações', 'Clientes (A a Z)', 'Clientes de A a Z'],
      ['Operações', 'Projetos', 'Projetos'],
      ['Operações', 'Aprovações', 'Aprovações'],
      ['Operações', 'Onboarding', 'Onboarding'],
      ['Operações', 'Relatórios dos sites', 'Relatórios dos sites'],
      ['Operações', 'Contratos e vencimentos', 'Contratos e vencimentos'],
      ['Marketing', 'Instagram da Mawe', 'Marketing da Mawe'],
      ['Marketing', 'Calendário de conteúdo', 'Calendário de conteúdo'],
      ['Marketing', 'Tráfego pago', 'Tráfego pago'],
      ['Administrativo', 'Visão geral', 'Administrativo'],
      ['Administrativo', 'Financeiro', 'Financeiro'],
      ['Administrativo', 'Relatório do mês', /^Relatório de /],
      ['Administrativo', 'Serviços e preços', 'Serviços e preços'],
      ['Administrativo', 'Equipe', 'Equipe'],
      ['Administrativo', 'Categorias', 'Categorias'],
      ['Administrativo', 'Sistema', 'Sistema'],
      ['Agência', 'Processos', 'Processos'],
      ['Agência', 'Treinamento', 'Treinamento'],
      ['Agência', 'Kit da agência', 'Kit da agência'],
      [null, 'Início', 'Central da agência'],
    ];
    for (const [group, label, title] of sections) {
      if (group) {
        const toggle = page.locator('.sidebar .nav-group__toggle', { hasText: group });
        if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
      }
      await page.locator('.sidebar a.nav__item', { has: page.getByText(label, { exact: true }) }).first().click();
      await expectTitle(title);
      assert.equal(await page.locator('.sidebar .nav__item.is-active .nav__label').innerText(), label);
    }
    assert.equal(await page.locator('.sidebar .nav__item', { hasText: 'Central de agentes' }).count(), 0, 'agentes saiu do menu');
    // Clicar no grupo esconde os itens de baixo, mesmo sendo a área atual, e lembra depois de recarregar.
    await go('#/comercial');
    const comercial = page.locator('.sidebar .nav-group__toggle', { hasText: 'Comercial' });
    assert.equal(await comercial.getAttribute('aria-expanded'), 'true');
    await comercial.click();
    await page.locator('#nav-comercial').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.sidebar a.nav__item', { has: page.getByText('Propostas e contratos', { exact: true }) }).isVisible(), false);
    await page.reload();
    await page.waitForSelector('.page-title');
    assert.equal(await page.locator('.sidebar .nav-group__toggle', { hasText: 'Comercial' }).getAttribute('aria-expanded'), 'false');
    await page.locator('.sidebar .nav__collapse').click();
    assert.equal(await page.locator('.sidebar .nav-group__items:visible').count(), 0, 'Fechar todas');
    await page.evaluate(() => localStorage.removeItem('mawe-os:menu-aberto'));
  });

  await step('cria uma tarefa e ela aparece para a equipe', async () => {
    await go('#/tarefas');
    await page.getByRole('button', { name: 'Nova tarefa' }).first().click();
    await page.locator('dialog.modal input[name=title]').fill('Teste automatizado de tarefa');
    const chip = (id) => page.locator('dialog.modal label.people-chip', { has: page.locator(`input[value="${id}"]`) });
    await chip('maria').click(); // desmarca quem está criando
    await chip('wesley').click();
    await page.locator('dialog.modal [data-people-input]').fill('Ana Teste');
    await page.locator('dialog.modal [data-people-input]').press('Enter');
    assert.equal(await page.locator('dialog.modal input[name=assigneeIds]:checked').count(), 2);
    await page.locator('dialog.modal select[name=priority]').selectOption('alta');
    await submitModal();
    await page.getByText('Teste automatizado de tarefa').waitFor();
    const row = page.locator('.table--tasks tbody tr', { hasText: 'Teste automatizado de tarefa' });
    assert.match(await row.locator('td[data-label="Responsável"]').innerText(), /Wesley e Ana/);
  });

  await step('filtra tarefas por responsável e situação', async () => {
    await page.locator('.segmented__item', { hasText: 'Wesley' }).click();
    const rows = page.locator('.table--tasks tbody tr');
    const count = await rows.count();
    for (let i = 0; i < count; i++) assert.match(await rows.nth(i).innerText(), /Wesley/);
    await page.locator('.segmented__item', { hasText: 'Atrasadas' }).click();
    assert.ok((await rows.count()) > 0);
    assert.ok(await page.locator('.table--tasks tbody tr .due--overdue').count() === (await rows.count()));
    await page.locator('.segmented__item', { hasText: 'Equipe' }).click();
    await page.locator('.segmented__item', { hasText: 'Abertas' }).click();
  });

  await step('busca mantém o foco no campo enquanto digita', async () => {
    await page.locator('#task-search').pressSequentially('automatizado');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'task-search');
    assert.equal(await page.locator('.table--tasks tbody tr').count(), 1);
    await page.locator('#task-search').fill('');
  });

  await step('conclui uma tarefa pelo checkbox', async () => {
    const row = page.locator('tr', { hasText: 'Teste automatizado de tarefa' });
    await row.locator('input[type=checkbox]').click();
    await page.locator('.toast', { hasText: 'Tarefa concluída.' }).waitFor();
    await page.locator('.segmented__item', { hasText: 'Concluídas' }).click();
    await page.getByText('Teste automatizado de tarefa').waitFor();
    await page.locator('.segmented__item', { hasText: 'Abertas' }).click();
  });

  await step('texto digitado não é executado como código (proteção XSS)', async () => {
    await page.getByRole('button', { name: 'Nova tarefa' }).first().click();
    await page.locator('dialog.modal input[name=title]').fill('<img src=x onerror="window.__xss=1">');
    await submitModal();
    await page.getByText('<img src=x onerror="window.__xss=1">').waitFor();
    assert.equal(await page.evaluate(() => window.__xss), undefined);
  });

  await step('cadastra oportunidade, registra histórico e muda etapa', async () => {
    await go('#/comercial/funil');
    assert.equal(await page.locator('.board__column').count(), 7);
    await page.getByRole('button', { name: 'Novo lead' }).first().click();
    await page.locator('dialog.modal input[name=company]').fill('Empresa Teste E2E');
    await page.locator('dialog.modal input[name=estimatedValue]').fill('2.500');
    await page.locator('dialog.modal select[name=stage]').selectOption('negociacao');
    await submitModal();
    await page.locator('.opp-card', { hasText: 'Empresa Teste E2E' }).click();
    await expectTitle('Empresa Teste E2E');
    assert.match(await page.locator('.info').innerText(), /R\$\s?2\.500/);
    await page.locator('#opp-note').fill('Ligação feita, cliente pediu proposta.');
    await page.locator('#opp-note').press('Enter');
    await page.getByText('Ligação feita, cliente pediu proposta.').waitFor();
    await page.locator('#opp-stage').selectOption('aguardando');
    await page.getByText(/Negociação → Aguardando resposta/).waitFor();
  });

  await step('prepara contexto da oportunidade para o agente comercial', async () => {
    await page.getByRole('button', { name: 'Preparar para o agente comercial' }).click();
    await page.waitForURL(/#\/agentes\/comercial/);
    await expectTitle('Agente comercial');
    assert.match(await page.locator('#agent-message').inputValue(), /Oportunidade: Empresa Teste E2E/);
  });

  await step('converte oportunidade ganha em cliente', async () => {
    await go('#/comercial/funil');
    await page.locator('.segmented__item', { hasText: 'Lista' }).click();
    await page.locator('table a', { hasText: 'Empresa Teste E2E' }).click();
    await page.locator('#opp-stage').selectOption('ganho');
    await page.getByRole('button', { name: 'Converter em cliente' }).click();
    await page.waitForURL(/#\/clientes\/cli_/);
    await expectTitle('Empresa Teste E2E');
  });

  await step('registra parcela e marca como paga', async () => {
    await page.getByRole('button', { name: 'Registrar parcela' }).click();
    await page.locator('dialog.modal input[name=description]').fill('Entrada');
    await page.locator('dialog.modal input[name=amount]').fill('1.000,00');
    await submitModal();
    const item = page.locator('.installment', { hasText: 'Entrada' });
    await item.locator('input[type=checkbox]').check();
    await page.locator('.installment.is-paid', { hasText: 'Entrada' }).waitFor();
    assert.match(await page.locator('.finance-summary').innerText(), /Recebido\s*R\$\s?1\.000,00/);
  });

  await step('cria projeto a partir do cliente com etapas padrão', async () => {
    await page.getByRole('button', { name: 'Novo projeto' }).click();
    await page.locator('dialog.modal .type-chooser__item', { hasText: 'Site' }).first().click();
    await page.locator('dialog.modal input[name=name]').fill('Site Teste E2E');
    await page.locator('dialog.modal input[name=dueDate]').fill('2030-01-15');
    await page.locator('dialog.modal input[name=repository]').fill('github.com/exemplo/site-teste');
    await submitModal();
    await page.waitForURL(/#\/projetos\/prj_/);
    await expectTitle('Site Teste E2E');
    assert.equal(await page.locator('.stage').count(), 6);
    await page.locator('.ext-link', { hasText: 'github.com/exemplo/site-teste' }).waitFor();
  });

  await step('avança etapa, usa checklist e registra decisão', async () => {
    await page.locator('.stage__button').first().click();
    await page.locator('.stage--em_andamento').first().waitFor();
    await page.locator('#checklist-new').fill('Item extra de teste');
    await page.locator('#checklist-new').press('Enter');
    const item = page.locator('.checklist__item', { hasText: 'Item extra de teste' });
    await item.locator('input[type=checkbox]').check();
    await page.locator('.checklist__item.is-done', { hasText: 'Item extra de teste' }).waitFor();
    await page.locator('.panel', { hasText: 'Decisões' }).getByRole('button', { name: 'Registrar' }).click();
    await page.locator('dialog.modal input[name=title]').fill('Usar paleta neutra');
    await submitModal();
    await page.locator('.decision', { hasText: 'Usar paleta neutra' }).waitFor();
  });


  // ------------------------------------------------------------ Novas áreas

  const modal = () => page.locator('dialog.modal');

  await step('funil: adiciona, renomeia, reordena e remove etapa sem perder oportunidades', async () => {
    await go('#/comercial/funil');
    await page.getByRole('tab', { name: 'Funil' }).click();
    const columnsBefore = await page.locator('.board__column').count();
    assert.ok(columnsBefore > 0);
    await page.getByRole('button', { name: 'Etapas do funil' }).click();
    await modal().locator('#stage-new').fill('Reunião marcada');
    await modal().locator('#stage-new').press('Enter');
    await modal().locator('.stage-editor__row input[value="Reunião marcada"]').waitFor();
    // Nova etapa entra antes de "Fechou".
    const labels = await modal().locator('.stage-editor__row input[id^="stage-"]').evaluateAll((els) => els.map((e) => e.value));
    assert.deepEqual(labels.slice(-3), ['Reunião marcada', 'Fechou', 'Não rolou']);
    // Renomeia
    const input = modal().locator('.stage-editor__row input[value="Reunião marcada"]');
    await input.fill('Reunião agendada');
    await input.press('Tab');
    await page.locator('.toast', { hasText: 'Etapa renomeada' }).waitFor();
    // Sobe uma posição
    await modal().getByRole('button', { name: 'Subir Reunião agendada' }).click();
    await modal().locator('.stage-editor__row').nth(labels.length - 4).locator('input[value="Reunião agendada"]').waitFor();
    await modal().getByRole('button', { name: 'Concluir' }).click();
    assert.equal(await page.locator('.board__column').count(), columnsBefore + 1);
    // Remove uma etapa com oportunidades: pede destino e move.
    await page.getByRole('button', { name: 'Etapas do funil' }).click();
    const negotiationCount = Number(await modal().locator('.stage-editor__row', { has: page.locator('input[value="Negociação"]') }).locator('.stage-editor__count').innerText());
    assert.ok(negotiationCount > 0);
    await modal().getByRole('button', { name: 'Remover Negociação' }).click();
    await modal().locator('select[name=target]').selectOption({ label: 'Reunião agendada' });
    await modal().getByRole('button', { name: 'Mover e remover etapa' }).click();
    await page.locator('.toast', { hasText: 'Etapa removida' }).waitFor();
    await modal().getByRole('button', { name: 'Concluir' }).click();
    const column = page.locator('.board__column', { has: page.locator('.board__title', { hasText: 'Reunião agendada' }) });
    assert.equal(await column.locator('.opp-card').count(), negotiationCount);
    assert.equal(await page.locator('.board__title', { hasText: 'Negociação' }).count(), 0);
  });

  await step('prospecção: registra contato e resposta, e o lead sai de "para agir hoje"', async () => {
    await page.locator('.opp-card__link').first().click();
    await page.waitForURL(/#\/comercial\/opp_/);
    const panelContacts = page.locator('.panel', { has: page.locator('.panel__title', { hasText: 'Contatos' }) });
    await panelContacts.waitFor();
    await panelContacts.getByRole('button', { name: 'Liguei' }).click();
    await modal().locator('input[name=note]').fill('Liguei e expliquei a prévia');
    await submitModal();
    await page.locator('.toast', { hasText: 'Contato registrado' }).waitFor();
    await panelContacts.locator('.contact-log__item', { hasText: 'Liguei e expliquei a prévia' }).waitFor();
    await panelContacts.getByRole('button', { name: 'Respondeu' }).click();
    await submitModal();
    await panelContacts.locator('.contact-log__item.is-reply').waitFor();
    // Quem chamar hoje conta a mensagem enviada.
    await go('#/comercial');
    assert.match(await page.locator('.call-numbers').innerText(), /enviada/);
    // Filtro rápido pelos cards do topo do funil (só 3 números).
    await go('#/comercial/funil');
    assert.equal(await page.locator('.cmetric').count(), 3);
    await page.locator('.cmetric', { hasText: 'Em conversa' }).click();
    await page.locator('.filter-chip', { hasText: 'aguardando o cliente' }).waitFor();
    await page.locator('.filter-chip').getByRole('button', { name: 'mostrar todos' }).click();
  });

  await step('comercial: mover para Perdido pergunta o motivo e aparece nos relatórios', async () => {
    await go('#/comercial/funil');
    await page.getByRole('tab', { name: 'Lista' }).click();
    await page.locator('.table .cell-main a').first().click();
    await page.waitForURL(/#\/comercial\/opp_/);
    await page.locator('#opp-stage').selectOption('perdido');
    await modal().locator('select[name=reason]').selectOption('Achou caro');
    await submitModal();
    await page.locator('.toast', { hasText: 'Motivo registrado' }).waitFor();
    await go('#/comercial/relatorios');
    await page.locator('.hbars__row', { hasText: 'Achou caro' }).waitFor();
    await go('#/comercial/funil');
    await page.getByRole('tab', { name: 'Funil' }).click();
  });

  await step('serviços: cadastra, aparece no catálogo e desativa', async () => {
    await go('#/servicos');
    assert.ok((await page.locator('.service-card').count()) >= 9, 'catálogo inicial deveria existir');
    await page.getByRole('button', { name: 'Novo serviço' }).click();
    await modal().locator('input[name=name]').fill('Pacote de feed E2E');
    await modal().locator('select[name=category]').selectOption('conteudo');
    await modal().locator('input[name=price]').fill('350');
    await modal().locator('textarea[name=includes]').fill('8 posts no feed\n4 stories');
    await submitModal();
    const card = page.locator('.service-card', { hasText: 'Pacote de feed E2E' });
    await card.waitFor();
    await card.getByRole('button', { name: 'Desativar' }).click();
    await page.locator('.service-card', { hasText: 'Pacote de feed E2E' }).waitFor({ state: 'detached' });
    await page.getByRole('tab', { name: /Todos/ }).click();
    await page.locator('.service-card.is-inactive', { hasText: 'Pacote de feed E2E' }).getByRole('button', { name: 'Ativar' }).click();
  });

  await step('proposta: soma serviços, envia, aceita e cria projetos e parcelas', async () => {
    await go('#/comercial/propostas');
    await expectTitle('Propostas e contratos');
    await page.getByRole('button', { name: 'Nova proposta' }).first().click();
    await modal().locator('select[name=to]').selectOption({ label: 'Studio Equilíbrio Pilates' });
    await modal().locator('input[name=svc][value=svc_landing]').check();
    await modal().locator('input[name=svc][value=svc_essencial]').check();
    await modal().locator('[data-proposal-total]', { hasText: 'R$ 600,00 + R$ 49,99/mês' }).waitFor();
    await modal().locator('input[name="price:svc_landing"]').fill('650');
    await modal().locator('[data-proposal-total]', { hasText: 'R$ 650,00 + R$ 49,99/mês' }).waitFor();
    await modal().locator('input[name=contractLink]').fill('drive.google.com/contrato-teste');
    await submitModal();
    await page.waitForURL(/#\/comercial\/propostas\/ppl_/);
    await page.getByRole('tab', { name: 'Enviada' }).click();
    await page.locator('.page-header .badge', { hasText: 'Enviada' }).waitFor();
    await page.getByRole('tab', { name: 'Aceita' }).click();
    await modal().getByRole('button', { name: 'Confirmar' }).click();
    await page.locator('.toast', { hasText: '2 projetos criados' }).waitFor();
    await page.locator('.panel', { hasText: 'Projetos criados' }).locator('a', { hasText: 'Plano Essencial' }).waitFor();
    await go('#/financeiro');
    await page.locator('.movement:not(.is-paid)', { hasText: 'Studio Equilíbrio Pilates · Entrada (50%)' }).waitFor();
  });

  await step('projetos: plano mensal com renovação, filtro por tipo e exclusão com confirmação', async () => {
    await go('#/projetos');
    await page.getByRole('tab', { name: /Plano mensal/ }).click();
    const plan = page.locator('.project-card', { hasText: 'Studio Equilíbrio Pilates' }).first();
    await plan.click();
    await page.waitForURL(/#\/projetos\/prj_/);
    await expectTitle(/^Plano Essencial – Studio Equilíbrio Pilates – [A-ZÇ][a-zç]+\/\d{4}$/);
    assert.equal(await page.locator('.panel', { hasText: 'Repositório GitHub' }).count(), 0, 'plano não mostra GitHub');
    await page.locator('.panel', { hasText: 'Pasta das artes' }).waitFor();
    await page.getByRole('button', { name: 'Renovar para o próximo mês' }).click();
    await page.locator('.toast', { hasText: 'Plano renovado' }).waitFor();
    assert.equal(await page.locator('.month-list__item').count(), 2);
    // Excluir: pede confirmação; cancelar não apaga.
    const title = await h1();
    await page.locator('.page-header').getByRole('button', { name: 'Excluir' }).click();
    await modal().locator('.confirm-text', { hasText: 'Tem certeza que deseja excluir este projeto?' }).waitFor();
    await modal().getByRole('button', { name: 'Cancelar' }).click();
    await expectTitle(title);
    await page.locator('.page-header').getByRole('button', { name: 'Excluir' }).click();
    await modal().getByRole('button', { name: 'Excluir projeto' }).click();
    await page.waitForURL(/#\/projetos$/);
    assert.equal(await page.locator('.project-card', { hasText: title }).count(), 0);
  });

  await step('projetos: pacote de conteúdo com quantidades no checklist', async () => {
    await go('#/projetos');
    await page.getByRole('button', { name: 'Novo projeto' }).click();
    await modal().locator('.type-chooser__item', { hasText: 'Pacote de conteúdo' }).click();
    await modal().locator('input[name=name]').fill('Pacote E2E');
    await modal().locator('input[name=dueDate]').fill('2030-02-01');
    await modal().locator('input[name=posts]').fill('6');
    await modal().locator('input[name=stories]').fill('10');
    await submitModal();
    await page.waitForURL(/#\/projetos\/prj_/);
    await page.locator('.checklist__item', { hasText: '6 posts no feed' }).waitFor();
    await page.locator('.checklist__item', { hasText: '10 stories' }).waitFor();
    await page.locator('.stage__name', { hasText: 'Criação das artes' }).waitFor();
  });

  await step('calendário: cria conteúdo ligado ao projeto e muda status na semana', async () => {
    await page.locator('.panel', { hasText: 'Conteúdos no calendário' }).getByRole('button', { name: 'Novo conteúdo' }).click();
    await modal().locator('input[name=title]').fill('Post de teste E2E');
    await modal().locator('input[name=date]').fill(await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }));
    await submitModal();
    await page.locator('.content-mini', { hasText: 'Post de teste E2E' }).waitFor();
    await go('#/calendario');
    await page.locator('.cal-item', { hasText: 'Post de teste E2E' }).waitFor();
    await page.getByRole('tab', { name: 'Semana' }).click();
    const card = page.locator('.cal-card', { hasText: 'Post de teste E2E' });
    await card.locator('select').selectOption('postado');
    await page.locator('.toast', { hasText: 'Postado' }).waitFor();
    await page.getByRole('tab', { name: 'Cor por status' }).click();
    await page.locator('.cal-card.tone--success', { hasText: 'Post de teste E2E' }).waitFor();
    await page.getByRole('tab', { name: 'Mês' }).click();
  });

  await step('financeiro: despesa do bolso de um sócio, recorrente gerada sozinha e resumo', async () => {
    await go('#/financeiro');
    await page.getByRole('button', { name: 'Nova despesa' }).click();
    await modal().locator('input[name=description]').fill('Hospedagem E2E');
    await modal().locator('input[name=amount]').fill('19,90');
    await modal().locator('select[name=category]').selectOption('Hospedagem');
    await modal().locator('select[name=situation]').selectOption('pago');
    await modal().locator('select[name=paidBy]').selectOption('maria');
    await submitModal();
    await page.locator('.movement', { hasText: 'Hospedagem E2E' }).locator('.badge', { hasText: 'Do bolso: Maria' }).waitFor();
    await page.locator('.notice', { hasText: 'Pago do bolso dos sócios' }).waitFor();
    // Recorrente: cadastra uma vez, vencimento aparece sozinho no mês.
    await page.getByRole('button', { name: 'Despesa recorrente' }).click();
    await modal().locator('input[name=description]').fill('Assinatura E2E');
    await modal().locator('input[name=amount]').fill('50');
    await submitModal();
    const rec = page.locator('.movement', { hasText: 'Assinatura E2E' });
    await rec.waitFor();
    await rec.locator('input[type=checkbox]').check();
    await page.locator('.movement.is-paid', { hasText: 'Assinatura E2E' }).waitFor();
    // Próximo mês também tem a ocorrência, sem cadastrar de novo.
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await page.locator('.movement:not(.is-paid)', { hasText: 'Assinatura E2E' }).waitFor();
    await page.getByRole('button', { name: 'Mês atual' }).click();
    await page.getByRole('tab', { name: /Despesas recorrentes/ }).click();
    await page.locator('tr', { hasText: 'Assinatura E2E' }).waitFor();
    await page.getByRole('tab', { name: 'Entradas e saídas' }).click();
  });

  await step('financeiro: caixa de todos os meses, mês a mês, período e reservas', async () => {
    await go('#/financeiro');
    await page.locator('.cash-bar__value').waitFor();
    assert.match(await page.locator('.cash-bar__value').innerText(), /R\$/);
    await page.locator('.segmented__item', { hasText: 'Desde o início' }).click();
    await page.locator('.panel__title', { hasText: 'desde o início' }).waitFor();
    await page.getByRole('tab', { name: /Mês a mês/ }).click();
    await page.locator('table tfoot', { hasText: 'Total' }).waitFor();
    await page.getByRole('tab', { name: /Reservas/ }).click();
    await page.getByRole('button', { name: 'Nova reserva' }).first().click();
    await modal().locator('input[name=name]').fill('Ferramentas E2E');
    await modal().locator('input[name=goal]').fill('300');
    await submitModal();
    const card = page.locator('.reserve-card', { hasText: 'Ferramentas E2E' });
    await card.getByRole('button', { name: 'Guardar' }).click();
    await modal().locator('input[name=amount]').fill('120');
    await submitModal();
    await card.locator('.reserve-card__value', { hasText: 'R$ 120,00' }).waitFor();
    await page.locator('.cash-bar__parts', { hasText: 'Em reservas' }).waitFor();
    await page.getByRole('tab', { name: /Entradas e saídas/ }).click();
    await page.getByRole('tab', { name: 'Mês', exact: true }).click();
  });

  await step('clientes: ativa plano mensal, cobrança aparece e marca como pago', async () => {
    await go('#/clientes');
    await page.locator('.az-row').first().click();
    await page.waitForURL(/#\/clientes\/cli_/);
    await page.locator('.client-summary').waitFor();
    await page.getByRole('button', { name: 'Ativar plano' }).click();
    await modal().locator('select[name=serviceId]').selectOption('svc_essencial');
    await modal().locator('input[name=name]').fill('Plano Essencial');
    await modal().locator('input[name=amount]').fill('49,99');
    await submitModal();
    const month = page.locator('.plan__month').first();
    await month.waitFor();
    await month.locator('input[type=checkbox]').check();
    await page.locator('.plan__month.is-paid').first().waitFor();
    await page.locator('.client-summary', { hasText: '49,99/mês' }).waitFor();
    // Link e domínio
    await page.getByRole('button', { name: 'Adicionar link' }).click();
    await modal().locator('input[name=label]').fill('Site publicado');
    await modal().locator('input[name=url]').fill('https://exemplo.com.br');
    await submitModal();
    await page.locator('.link-rows a', { hasText: 'Site publicado' }).waitFor();
  });

  await step('categorias: cria categoria de serviço e ela aparece no cadastro de serviço', async () => {
    await go('#/categorias/servico');
    await expectTitle('Categorias');
    await page.locator('#category-new').fill('Identidade visual E2E');
    await page.locator('#category-new').press('Enter');
    await page.locator('.category-row input[value="Identidade visual E2E"]').waitFor();
    await go('#/servicos');
    await page.getByRole('button', { name: 'Novo serviço' }).click();
    const options = await modal().locator('select[name=category] option').allInnerTexts();
    assert.ok(options.includes('Identidade visual E2E'), 'categoria nova deveria aparecer no formulário');
    assert.ok(options.includes('Google Meu Negócio'), 'Google Meu Negócio deveria existir');
    await modal().getByRole('button', { name: 'Cancelar' }).click();
  });

  await step('busca rápida: Ctrl+K encontra e abre um lead', async () => {
    await go('#/painel');
    await page.keyboard.press('Control+k');
    await modal().locator('#global-search').fill('studio equil');
    await modal().locator('.search-result', { hasText: 'Studio Equilíbrio' }).first().waitFor();
    await modal().locator('#global-search').press('Enter');
    await page.waitForURL(/#\/(comercial|clientes)\//);
  });

  await step('equipe: mostra quem faz o quê e a atividade recente', async () => {
    await go('#/equipe');
    await expectTitle('Equipe');
    assert.ok((await page.locator('.team-card').count()) >= 2);
    await page.locator('.activity__item').first().waitFor();
  });

  await step('tráfego pago: campanha com custo por resultado calculado', async () => {
    await go('#/trafego');
    await page.getByRole('button', { name: 'Nova campanha' }).click();
    await modal().locator('input[name=name]').fill('Campanha E2E');
    await modal().locator('input[name=budget]').fill('100');
    await modal().locator('input[name=spent]').fill('40');
    await modal().locator('input[name=results]').fill('8');
    await modal().locator('textarea[name=learnings]').fill('Vídeo foi melhor que imagem');
    await submitModal();
    const card = page.locator('.campaign', { hasText: 'Campanha E2E' });
    await card.locator('.metric', { hasText: 'Custo por resultado' }).locator('strong', { hasText: 'R$ 5,00' }).waitFor();
    await page.locator('.learning-list', { hasText: 'Vídeo foi melhor que imagem' }).waitFor();
  });

  await step('planejamento: metas do mês com progresso; contas aparecem no Pra fazer hoje', async () => {
    await go('#/planejamento');
    await page.getByRole('button', { name: 'Definir metas' }).click();
    await modal().locator('input[name=revenue]').fill('5000');
    await modal().locator('input[name=contacts]').fill('40');
    await submitModal();
    const goals = page.locator('.goals-panel');
    await goals.locator('.goal', { hasText: 'Faturamento do mês' }).locator('small', { hasText: 'de R$ 5.000' }).waitFor();
    await goals.locator('.goal__sources', { hasText: 'Google Maps' }).waitFor();
    await go('#/painel');
    await page.locator('.todo-panel .todo__kind', { hasText: 'Financeiro' }).first().waitFor();
  });

  await step('comercial: exclui uma oportunidade pelo card e várias de uma vez', async () => {
    await go('#/comercial/funil');
    const before = await page.locator('.opp-card').count();
    const first = page.locator('.opp-card').first();
    const name = await first.locator('.opp-card__company').innerText();
    await first.hover();
    await first.locator('.opp-card__delete').click();
    await modal().getByRole('button', { name: 'Excluir' }).click();
    await page.locator('.toast', { hasText: 'Oportunidade excluída' }).waitFor();
    assert.equal(await page.locator('.opp-card__company', { hasText: name }).count(), 0);
    assert.equal(await page.locator('.opp-card').count(), before - 1);

    await page.getByRole('button', { name: 'Selecionar várias' }).click();
    await page.locator('.opp-card--pick button').nth(0).click();
    await page.locator('.opp-card--pick button').nth(1).click();
    assert.match(await page.locator('.bulk-bar__count').innerText(), /^2 selecionadas/);
    await page.locator('.bulk-bar').getByRole('button', { name: 'Excluir' }).click();
    await modal().getByRole('button', { name: 'Excluir' }).click();
    await page.locator('.toast', { hasText: '2 oportunidades excluídas' }).waitFor();
    assert.equal(await page.locator('.opp-card').count(), before - 3);
    assert.equal(await page.locator('.bulk-bar').count(), 0, 'modo de seleção deveria fechar');

    await page.locator('#commercial-search').fill('zzz-nada');
    assert.equal(await page.locator('.opp-card').count(), 0);
    await page.locator('#commercial-search').fill('');
  });

  await step('biblioteca: abre modelo, alterna categorias e mostra decisões', async () => {
    await go('#/biblioteca');
    await page.locator('.msg-card__title').first().click();
    await page.locator('dialog.modal .library-content').first().waitFor();
    await page.keyboard.press('Escape');
    // Mensagens com opções: grupo Follow-up, troca de opção e "Ler mais".
    await page.locator('.segmented__item', { hasText: 'Follow-up' }).click();
    assert.match(await page.locator('.msg-card').first().locator('.msg-card__tags').innerText(), /Primeira mensagem/);
    const withOptions = page.locator('.msg-card', { has: page.getByRole('tab', { name: 'Opção 2' }) }).first();
    const title = await withOptions.locator('.msg-card__title').innerText();
    await withOptions.getByRole('tab', { name: 'Opção 2' }).click();
    await page.locator('.msg-card', { hasText: title }).getByRole('button', { name: 'Copiar opção 2' }).waitFor();
    await page.locator('#library-search').fill('sumiu');
    await page.locator('.segmented__item', { hasText: 'Todas' }).first().click();
    await page.locator('.msg-card', { hasText: 'Cliente sumiu depois da prévia' }).waitFor();
    assert.equal(await page.locator('.msg-card').count(), 1);
    await page.locator('#library-search').fill('');
    await page.locator('.segmented__item', { hasText: 'Checklists' }).click();
    await page.waitForURL(/#\/biblioteca\/checklist/);
    await page.locator('.segmented__item', { hasText: 'Decisões' }).click();
    await page.locator('.decision-log__item', { hasText: 'Usar paleta neutra' }).waitFor();
  });

  await step('prospecção: rotina do dia com caixinhas e mensagem do dia com opções', async () => {
    await go('#/comercial');
    const routine = page.locator('.routine');
    await routine.locator('.routine__head', { hasText: '0 de 5' }).waitFor();
    await routine.locator('.checklist__item').first().locator('input').check();
    await routine.locator('.routine__head', { hasText: '1 de 5' }).waitFor();
    const row = page.locator('.call-row', { has: page.getByRole('button', { name: 'Mensagem' }) }).first();
    await row.getByRole('button', { name: 'Mensagem' }).click();
    await page.locator('dialog.modal .msg-pick__text').first().waitFor();
    assert.doesNotMatch(await page.locator('dialog.modal .msg-pick__text').first().innerText(), /\{\{nome\}\}/, 'o nome do cliente entra no texto');
    await page.keyboard.press('Escape');
  });

  await step('projeto: Enviei a prévia, limite de artes e mensagem de cliente sumido', async () => {
    await go('#/projetos/prj_trigo');
    const panel = page.locator('.panel', { hasText: 'Entrega e pagamento' });
    await panel.getByRole('button', { name: 'Enviei a prévia' }).click();
    await panel.locator('.delivery__preview', { hasText: 'Prévia enviada hoje' }).waitFor();
    await panel.getByRole('button', { name: 'Editar limites' }).click();
    await modal().locator('input[name=arts]').fill('1');
    await submitModal();
    await panel.getByRole('button', { name: '+1 arte' }).click();
    await panel.locator('.usage.is-limit', { hasText: 'Artes entregues' }).waitFor();
    await panel.getByRole('button', { name: 'Mensagem: cobrar extra' }).click();
    await page.locator('dialog.modal .msg-pick__text').first().waitFor();
    await page.keyboard.press('Escape');
    await panel.getByRole('button', { name: 'Mensagem: cliente sumiu' }).click();
    await page.locator('dialog.modal', { hasText: 'Cliente sumiu depois da prévia' }).waitFor();
    await page.keyboard.press('Escape');
  });

  await step('avisos: o sininho e a lista de avisos do dia', async () => {
    await go('#/avisos');
    await expectTitle('Avisos');
    const count = await page.locator('.todo').count();
    const badge = page.locator('.sidebar .nav__item', { hasText: 'Avisos' }).locator('.nav__count');
    if (count) assert.equal(await badge.innerText(), String(count));
  });

  await step('banco de conteúdo: guarda um story e marca como postado', async () => {
    await go('#/conteudo');
    await expectTitle('Banco de conteúdo');
    await page.getByRole('button', { name: 'Novo conteúdo' }).click();
    await modal().locator('input[name=title]').fill('Bom dia de trabalho');
    await modal().locator('textarea[name=text]').fill('Começando o dia criando sites para negócios locais');
    await modal().locator('input[name=theme]').fill('Bastidores');
    await submitModal();
    const card = page.locator('.bank-card', { hasText: 'Bom dia de trabalho' });
    await card.waitFor();
    await card.getByRole('button', { name: 'Postei hoje' }).click();
    await page.locator('.bank-card', { hasText: 'Bom dia de trabalho' }).locator('.bank-card__used', { hasText: 'hoje' }).waitFor();
  });

  await step('aprendizados: importa o caderno do curso e marca como praticado', async () => {
    await go('#/aprendizados');
    await expectTitle('Aprendizados');
    await page.getByRole('button', { name: 'Importar anotações do curso' }).first().click();
    await page.locator('.learning', { hasText: 'Os 7 princípios do design' }).waitFor();
    await page.locator('.learning', { hasText: 'Os 7 princípios do design' }).locator('input[type=checkbox]').check();
    await page.locator('.learning-progress', { hasText: '1 de' }).waitFor();
    await go('#/painel');
    await page.locator('.learning-day .learning__title').waitFor();
  });

  await step('coordenador registra pedido sem simular IA e sugere encaminhamento', async () => {
    await go('#/agentes/coordenador');
    await page.locator('#agent-message').fill('Preciso de uma proposta e uma mensagem de acompanhamento para um cliente');
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    const system = page.locator('.msg--system').last();
    await system.waitFor();
    const text = await system.innerText();
    assert.match(text, /não é resposta de IA/);
    assert.match(text, /Agente comercial/);
    await system.getByRole('button', { name: /Encaminhar ao Agente comercial/ }).click();
    await page.waitForURL(/#\/agentes\/comercial/);
    await page.locator('.msg--user', { hasText: 'Preciso de uma proposta' }).waitFor();
  });

  await step('troca o perfil ativo para Wesley', async () => {
    await go('#/painel');
    await page.locator('.profile__option', { hasText: 'Wesley' }).click();
    await page.locator('.central-head__hello', { hasText: ', Wesley.' }).waitFor();
  });

  await step('dados persistem após recarregar a página', async () => {
    await page.reload();
    await page.waitForSelector('.page-title');
    await page.locator('.central-head__hello', { hasText: ', Wesley.' }).waitFor();
    await go('#/tarefas');
    await page.locator('.segmented__item', { hasText: 'Todas' }).click();
    await page.getByText('Teste automatizado de tarefa').waitFor();
  });

  await step('base vazia exibe estados vazios em todas as áreas', async () => {
    await go('#/sistema');
    await page.getByRole('button', { name: 'Começar com base vazia' }).click();
    await page.locator('dialog.modal').getByRole('button', { name: 'Apagar e começar' }).click();
    for (const hash of ['#/painel', '#/comercial', '#/comercial/funil', '#/comercial/propostas', '#/clientes', '#/projetos', '#/calendario', '#/tarefas', '#/financeiro', '#/trafego', '#/biblioteca/proposta', '#/aprovacoes', '#/notas', '#/chat', '#/contratos', '#/onboarding', '#/marketing', '#/marketing/ideias', '#/marketing/cases']) {
      await go(hash);
      assert.ok((await page.locator('.empty-state').count()) > 0, `sem estado vazio em ${hash}`);
    }
    assert.match(await page.locator('.env-banner').innerText(), /Base local/);
  });

  await step('restaura os dados de demonstração', async () => {
    await go('#/sistema');
    await page.getByRole('button', { name: 'Restaurar demonstração' }).click();
    await page.locator('dialog.modal').getByRole('button', { name: 'Restaurar' }).click();
    await go('#/clientes');
    assert.ok((await page.locator('.az-row').count()) >= 4);
  });

  await step('endereço inexistente mostra página não encontrada', async () => {
    await go('#/nao-existe');
    await expectTitle('Página não encontrada');
  });

  await step('painel: escreve as 3 prioridades do dia e o alinhamento da noite', async () => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await go('#/painel');
    await page.locator('#prio-0').fill('Fechar a proposta do Café Moenda');
    await page.locator('#prio-0').press('Tab');
    await page.locator('.prio').first().locator('input[type=checkbox]:not([disabled])').waitFor();
    await page.locator('.prio').first().locator('input[type=checkbox]').check();
    await page.locator('#align-tomorrow').fill('Mandar a prévia da clínica');
    await page.locator('#align-tomorrow').press('Tab');
    await page.waitForTimeout(150);
    await page.reload();
    await page.waitForSelector('.page-title');
    assert.equal(await page.locator('#prio-0').inputValue(), 'Fechar a proposta do Café Moenda');
    assert.ok(await page.locator('.prio').first().evaluate((el) => el.classList.contains('is-done')));
    assert.equal(await page.locator('#align-tomorrow').inputValue(), 'Mandar a prévia da clínica');
  });

  await step('início: botão "Mais uma prioridade" abre a 4ª linha', async () => {
    await go('#/painel');
    await page.getByRole('button', { name: 'Mais uma prioridade' }).click();
    await page.locator('#prio-3').waitFor();
    await page.locator('#prio-3').fill('Responder o grupo da Leci');
    await page.locator('#prio-3').press('Tab');
    await page.getByRole('button', { name: 'Tirar a prioridade 4' }).click();
    await page.locator('#prio-3').waitFor({ state: 'detached' });
  });

  await step('prospecção: Quem chamar hoje registra follow-up e resposta com um clique', async () => {
    await go('#/comercial');
    await expectTitle('Prospecção');
    const row = page.locator('.call-row--followup').first();
    const company = await row.locator('.call-row__name').innerText();
    await row.getByRole('button', { name: /Mandei/ }).click();
    await page.locator('.toast', { hasText: 'Mensagem registrada' }).waitFor();
    assert.equal(await page.locator('.call-row--followup', { hasText: company }).count(), 0, 'sai da lista depois do follow-up');
    const another = page.locator('.call-row--followup', { has: page.getByRole('button', { name: 'Respondeu' }) }).first();
    if (await another.count()) {
      await another.getByRole('button', { name: 'Respondeu' }).click();
      await page.locator('.toast', { hasText: 'Negociação' }).waitFor();
    }
  });

  await step('menu: Adicionar › Nota cria uma nota; nota particular não aparece para o outro', async () => {
    await page.locator('.sidebar').getByRole('button', { name: 'Adicionar' }).click();
    await modal().getByRole('button', { name: /Nota/ }).click();
    await modal().locator('textarea[name=text]').fill('Comprar domínio da Leci');
    await submitModal();
    await go('#/notas');
    await page.locator('.note', { hasText: 'Comprar domínio da Leci' }).waitFor();
    await page.getByRole('button', { name: 'Nova nota' }).first().click();
    await modal().locator('input[name=title]').fill('Só minha E2E');
    await modal().locator('textarea[name=text]').fill('particular');
    await modal().locator('input[name=private]').check();
    await submitModal();
    await page.locator('.note', { hasText: 'Só minha E2E' }).waitFor();
    await page.locator('.note', { hasText: 'Comprar domínio da Leci' }).getByRole('button', { name: 'Virar tarefa' }).click();
    await page.locator('.toast', { hasText: 'Tarefa criada' }).waitFor();
  });

  await step('chat: Enter envia a mensagem ligada a um cliente', async () => {
    await go('#/chat');
    await page.locator('#chat-related').selectOption({ index: 1 });
    await page.locator('#chat-text').fill('Mandei a prévia, ela pediu outra foto');
    await page.locator('#chat-text').press('Enter');
    await page.locator('.chat__msg.is-mine', { hasText: 'Mandei a prévia, ela pediu outra foto' }).waitFor();
    assert.equal(await page.locator('#chat-text').inputValue(), '');
    assert.ok((await page.locator('.chat__msg.is-mine .chat__meta a').count()) > 0, 'mostra o cliente ligado');
  });

  await step('planejamento: meta da semana e quadro de ideias', async () => {
    await go('#/planejamento');
    const col = page.locator('.week-col').first();
    await col.locator('input[name=text]').fill('Fechar 2 clientes');
    await col.locator('input[name=text]').press('Enter');
    await col.locator('.checklist__item', { hasText: 'Fechar 2 clientes' }).waitFor();
    await page.getByRole('button', { name: 'Nova ideia' }).first().click();
    await modal().locator('input[name=title]').fill('Curso de sites para iniciantes');
    await submitModal();
    const card = page.locator('.mini-card', { hasText: 'Curso de sites para iniciantes' });
    await card.getByRole('button', { name: 'Mover para Fazendo' }).click();
    await page.locator('.mini-board__col', { hasText: 'Fazendo' }).locator('.mini-card', { hasText: 'Curso de sites para iniciantes' }).waitFor();
  });

  await step('clientes: A a Z, onboarding, briefing, acesso sem senha e contrato', async () => {
    await go('#/clientes');
    await expectTitle('Clientes de A a Z');
    assert.ok((await page.locator('.az-group__letter').count()) > 0);
    await page.locator('#client-search').fill('padaria');
    assert.equal(await page.locator('.az-row').count(), 1);
    await page.locator('.az-row').first().click();
    await page.waitForURL(/#\/clientes\/cli_/);
    await page.locator('.subnav__item', { hasText: 'Onboarding' }).click();
    await page.locator('input[data-key="contrato"]').check();
    await page.locator('.checklist__item.is-done', { hasText: 'Contrato assinado' }).waitFor();
    await page.locator('.subnav__item', { hasText: 'Briefing' }).click();
    await page.locator('textarea[name="q_bq_negocio"]').fill('Padaria artesanal com pães de fermentação natural');
    await page.getByRole('button', { name: 'Salvar briefing' }).click();
    await page.locator('.toast', { hasText: 'Briefing salvo' }).waitFor();
    await page.locator('.subnav__item', { hasText: 'Acessos' }).click();
    await page.getByRole('button', { name: 'Novo acesso' }).click();
    await modal().locator('input[name=service]').fill('Instagram');
    await modal().locator('input[name=whereSaved]').fill('senha: 1234');
    await modal().locator('button[type=submit]').click();
    await page.locator('.toast', { hasText: 'Não guarde senhas' }).waitFor();
    await modal().locator('input[name=whereSaved]').fill('Bitwarden, pasta Clientes');
    await submitModal();
    await page.locator('.access-row', { hasText: 'Bitwarden' }).waitFor();
    await page.locator('.subnav__item', { hasText: 'Contratos' }).click();
    await page.getByRole('button', { name: 'Novo contrato' }).click();
    await modal().locator('select[name=kind]').selectOption('manutencao');
    const end = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    await modal().locator('input[name=endDate]').fill(end);
    await submitModal();
    await page.locator('.contract-row', { hasText: 'Manutenção mensal' }).locator('.badge', { hasText: 'Vence logo' }).waitFor();
    await go('#/contratos');
    await page.locator('.contract-row', { hasText: 'Manutenção mensal' }).getByRole('button', { name: 'Renovar' }).click();
    await page.locator('.toast', { hasText: 'Renovado' }).waitFor();
  });

  await step('marketing: anota seguidores do mês e move ideia de post', async () => {
    await go('#/marketing');
    await page.getByRole('button', { name: /Anotar/ }).first().click();
    await modal().locator('input[name=followers]').fill('1.250');
    await submitModal();
    await page.locator('.stat', { hasText: 'Seguidores hoje' }).locator('.stat__value', { hasText: '1.250' }).waitFor();
    await go('#/marketing/ideias');
    await page.getByRole('button', { name: 'Nova ideia' }).first().click();
    await modal().locator('input[name=title]').fill('Antes e depois E2E');
    await submitModal();
    await page.locator('.mini-card', { hasText: 'Antes e depois E2E' }).getByRole('button', { name: 'Mover para Gravando' }).click();
    await page.locator('.mini-board__col', { hasText: 'Gravando' }).locator('.mini-card', { hasText: 'Antes e depois E2E' }).waitFor();
    await go('#/marketing/origem');
    await page.locator('.table', { hasText: 'Google Maps' }).waitFor();
  });

  await step('site do cliente: Clarity, números do mês, PDF e código de instalação', async () => {
    await go('#/clientes');
    await page.locator('.az-row').first().click();
    await page.waitForURL(/#\/clientes\/cli_/);
    await page.locator('.subnav__item', { hasText: 'Site' }).click();
    await page.getByRole('button', { name: 'Configurar' }).first().click();
    await modal().locator('input[name=url]').fill('https://exemplo-ficticio.com.br');
    await modal().locator('input[name=clarityId]').fill('https://clarity.microsoft.com/projects/view/k8x2abc/dashboard');
    await submitModal();
    await page.locator('code', { hasText: 'k8x2abc' }).waitFor();
    await page.getByRole('button', { name: 'Anotar mês' }).click();
    await modal().locator('input[name=visits]').fill('1.234');
    await modal().locator('input[name=whatsapp]').fill('18');
    await submitModal();
    await page.locator('.stat__value', { hasText: '1.234' }).waitFor();
    await page.getByRole('button', { name: 'PDF para o cliente' }).click();
    await modal().locator('.doc', { hasText: 'RELATÓRIO DO SITE' }).waitFor();
    await modal().getByRole('button', { name: 'Fechar' }).first().click();
    await page.getByRole('button', { name: 'Código para o site' }).click();
    assert.match(await modal().locator('#site-snippet').inputValue(), /clarity\.ms\/tag/);
    await modal().getByRole('button', { name: 'Fechar' }).first().click();
    await go('#/sites');
    await expectTitle('Relatórios dos sites');
    assert.ok((await page.locator('.site-row').count()) >= 1);
  });

  await step('kit: orçamento rápido soma os serviços escolhidos', async () => {
    await go('#/kit');
    await page.locator('.quote-item').first().locator('input').check();
    await page.locator('.quote-item').nth(1).locator('input').check();
    const total = await page.locator('.quote-total__value').innerText();
    assert.notEqual(total.replace(/\s/g, ''), 'R$0,00');
    await go('#/kit/portfolio');
    await expectTitle('Kit da agência');
  });

  await step('projeto: anota horas trabalhadas', async () => {
    await go('#/projetos');
    await page.locator('a[href^="#/projetos/prj_"]').first().click();
    await page.waitForURL(/#\/projetos\/prj_/);
    await page.getByRole('button', { name: 'Anotar horas' }).click();
    await modal().locator('input[name=duration]').fill('1h30');
    await submitModal();
    await page.locator('.hours-list', { hasText: '1h30' }).waitFor();
  });

  await step('treinamento: marca "Li" no próprio progresso', async () => {
    await go('#/treinamento');
    await page.locator('.training-item').first().getByRole('button', { name: /^Li$/ }).click();
    await page.locator('.training-item').first().locator('.chip-toggle.is-on').waitFor();
    assert.match(await page.locator('.training-person.is-active').innerText(), /1 de \d+ lidos/);
  });

  await step('administrativo: baixa a planilha e o relatório do mês abre em PDF', async () => {
    await go('#/administrativo');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar planilha (.xlsx)' }).click()]);
    assert.match(download.suggestedFilename(), /^central-mawecreate-\d{4}-\d{2}-\d{2}\.xlsx$/);
    await go('#/relatorio');
    await page.getByRole('button', { name: 'Baixar PDF' }).click();
    await modal().locator('.doc', { hasText: 'RELATÓRIO DO MÊS' }).waitFor();
    await modal().getByRole('button', { name: 'Fechar' }).first().click();
  });

  await step('processos: cards por área, nova etapa e manual em PDF', async () => {
    await go('#/processos');
    await expectTitle('Processos');
    assert.ok((await page.locator('a.proc-card').count()) >= 5);
    await page.locator('a.proc-card').first().click();
    await page.locator('details.proc').first().waitFor();
    await page.locator('details.proc summary').first().click();
    assert.ok((await page.locator('details.proc[open] .proc__steps li').count()) > 2);
    await page.getByRole('button', { name: 'Nova etapa' }).click();
    await page.locator('dialog.modal input[name=title]').fill('Etapa de teste automatizado');
    await page.locator('dialog.modal textarea[name=steps]').fill('Primeiro passo\nSegundo passo');
    await submitModal();
    await page.locator('.proc__title', { hasText: 'Etapa de teste automatizado' }).waitFor();
    await go('#/processos');
    await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
    await page.getByRole('button', { name: 'Manual em PDF' }).click();
    await page.locator('dialog.modal .doc__title', { hasText: 'Manual de processos' }).waitFor();
    await page.locator('dialog.modal').getByRole('button', { name: 'Baixar PDF' }).click();
    assert.equal(await page.evaluate(() => window.__printed), 1);
    await page.locator('dialog.modal [data-action="modal:close"]').first().click();
  });

  await step('projeto: mostra como fazer a etapa e registra a aprovação com print', async () => {
    await go('#/projetos');
    const href = await page.locator('#view a[href^="#/projetos/"]', { hasText: 'Site da clínica' }).first().getAttribute('href');
    await go(href);
    await page.locator('.stage-guide .proc__steps li').first().waitFor();
    await page.getByRole('button', { name: 'Aprovou a prévia' }).click();
    // Print de 4×4 pixels (PNG) só para o teste.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFUlEQVR4XmPc0hPFAANMcBYDAx4OAFFyAaKl6tAbAAAAAElFTkSuQmCC', 'base64');
    await page.locator('dialog.modal input[type=file]').setInputFiles({ name: 'print.png', mimeType: 'image/png', buffer: png });
    await page.locator('dialog.modal textarea[name=quote]').fill('Amei! Pode publicar.');
    await submitModal();
    const item = page.locator('.approval', { hasText: 'Prévia aprovada' }).first();
    await item.waitFor();
    await page.waitForFunction(() => document.querySelector('.approval img[data-proof]')?.getAttribute('src')?.startsWith('data:image/'));
    await item.click();
    await page.locator('dialog.modal .approval-quote', { hasText: 'Amei! Pode publicar.' }).waitFor();
    await page.locator('dialog.modal [data-action="modal:close"]').first().click();
    await go('#/aprovacoes');
    await expectTitle('Aprovações');
    assert.ok((await page.locator('.approval').count()) >= 1);
  });

  await step('proposta: gera o contrato em PDF pedindo os dados do contratante', async () => {
    await go('#/comercial/propostas');
    const href = await page.locator('#view a[href^="#/comercial/propostas/"]').first().getAttribute('href');
    await go(href);
    await page.getByRole('button', { name: 'Proposta em PDF' }).click();
    await page.locator('dialog.modal .doc__title', { hasText: 'Proposta comercial' }).waitFor();
    await page.locator('dialog.modal [data-action="modal:close"]').first().click();
    await page.getByRole('button', { name: 'Contrato em PDF' }).click();
    await page.locator('dialog.modal input[name=clientDocument]').fill('111.222.333-44');
    await submitModal().catch(() => {});
    await page.locator('dialog.modal .doc__title', { hasText: 'Contrato de prestação de serviços' }).waitFor();
    assert.match(await page.locator('dialog.modal .doc').innerText(), /111\.222\.333-44/);
    await page.locator('dialog.modal [data-action="modal:close"]').first().click();
  });

  await step('cores do sistema: troca o tema e mantém depois de recarregar', async () => {
    await go('#/painel');
    await page.locator('.sidebar [data-action="theme:open"]').click();
    await page.locator('dialog.modal .theme-card', { hasText: 'Noite' }).click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.tema), 'noite');
    await page.reload();
    await page.waitForSelector('.page-title');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.tema), 'noite');
    // Rosa bebê: fundo rosa e menu claro.
    await page.locator('.sidebar [data-action="theme:open"]').click();
    await page.locator('dialog.modal .theme-card', { hasText: 'Rosa bebê' }).click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.tema), 'rosabebe');
    const menuBg = await page.locator('.sidebar').evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(menuBg, 'rgb(246, 211, 222)');
    await page.locator('dialog.modal').getByRole('button', { name: 'Fechar' }).click();
    await page.evaluate(() => localStorage.removeItem('mawe-os:tema'));
    await page.reload();
    await page.waitForSelector('.page-title');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.tema ?? null), null);
  });

  await step('celular: menu abre, navega e fecha', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await go('#/painel');
    await page.waitForTimeout(350); // animação do menu ao trocar de tamanho de tela
    assert.equal(await page.locator('.sidebar').evaluate((el) => el.getBoundingClientRect().right <= 0), true, 'menu deveria estar recolhido');
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.locator('.sidebar .nav__item', { hasText: 'Projetos' }).click();
    await page.waitForURL(/#\/projetos/);
    await expectTitle('Projetos');
    await page.waitForTimeout(350);
    assert.equal(await page.locator('body').evaluate((b) => b.classList.contains('nav-open')), false);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `rolagem horizontal indesejada: ${overflow}px`);
    for (const hash of ['#/calendario', '#/financeiro', '#/trafego', '#/servicos', '#/comercial/propostas', '#/processos', '#/aprovacoes', '#/painel']) {
      await go(hash);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(extra <= 0, `rolagem horizontal indesejada em ${hash}: ${extra}px`);
    }
  });

  console.log('\nCom login (Supabase simulado)\n');
  const titleOf = (p) => p.locator('.page-title, .auth-card__title').first().innerText();
  async function expectTitleOn(p, expected) {
    const matches = (text) => (expected instanceof RegExp ? expected.test(text) : text === expected);
    const deadline = Date.now() + 5000;
    let text = '';
    while (Date.now() < deadline) {
      text = await titleOf(p).catch(() => '');
      if (matches(text)) return;
      await p.waitForTimeout(50);
    }
    assert.fail(`título esperado ${expected}, encontrado "${text}"`);
  }
  async function login(p, email, password) {
    await p.locator('#login-email').fill(email);
    await p.locator('#login-password').fill(password);
    await p.getByRole('button', { name: 'Entrar' }).click();
  }
  const watchErrors = (p) => {
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('console', (m) => {
      if (m.type() === 'error' && !/404|Failed to load resource|status of 40[01]/.test(m.text())) errors.push(m.text());
    });
  };

  const mariaContext = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'pt-BR' });
  const maria = await mariaContext.newPage();
  watchErrors(maria);

  await step('sem login, o sistema mostra apenas a tela de entrada', async () => {
    await maria.goto(LOGIN_BASE + '#/clientes');
    await expectTitleOn(maria, 'Entrar');
    assert.equal(await maria.locator('.sidebar').isVisible(), false);
    assert.equal(await maria.locator('.az-row').count(), 0);
  });

  await step('senha errada mostra mensagem clara', async () => {
    await login(maria, 'maria@example.com', 'senha-errada');
    await maria.locator('.auth-message--error', { hasText: 'E-mail ou senha incorretos.' }).waitFor();
    assert.equal(await maria.locator('#login-email').inputValue(), 'maria@example.com');
  });

  await step('conta que não é membro não acessa os dados', async () => {
    await login(maria, 'intruso@example.com', 'senha-do-intruso-123');
    await expectTitleOn(maria, 'Conta sem acesso');
    await maria.getByRole('button', { name: 'Sair' }).click();
    await expectTitleOn(maria, 'Entrar');
  });

  await step('Maria entra e começa com a base vazia, sem dados fictícios', async () => {
    await login(maria, 'maria@example.com', 'senha-da-maria-123');
    await expectTitleOn(maria, 'Clientes de A a Z'); // volta para a página que tinha sido pedida
    assert.ok((await maria.locator('.empty-state').count()) > 0);
    await maria.goto(LOGIN_BASE + '#/painel');
    await expectTitleOn(maria, 'Central da agência');
    assert.match(await maria.locator('.env-banner').innerText(), /Conectado/);
    assert.match(await maria.locator('.profile').innerText(), /maria@example\.com/);
    assert.equal(await maria.locator('.profile__switch').count(), 0, 'não deve haver troca de perfil com login');
    assert.equal(await maria.locator('.demo-tag').count(), 0);
  });

  await step('Maria cria uma tarefa para o Wesley', async () => {
    await maria.goto(LOGIN_BASE + '#/tarefas');
    await maria.getByRole('button', { name: 'Nova tarefa' }).first().click();
    await maria.locator('dialog.modal input[name=title]').fill('Revisar contrato do cliente');
    await maria.locator('dialog.modal label.people-chip', { has: maria.locator('input[value="wesley"]') }).click();
    await maria.locator('dialog.modal button[type=submit]').click();
    await maria.getByText('Revisar contrato do cliente').waitFor();
    const saved = fakeSupabase.workspace.data.tasks.find((t) => t.title === 'Revisar contrato do cliente');
    assert.deepEqual(saved.assigneeIds, ['maria', 'wesley'], 'deveria ficar com os dois responsáveis');
    assert.equal(fakeSupabase.workspace.version, 2, 'deveria ter gravado no Supabase');
  });

  const wesleyContext = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'pt-BR' });
  const wesley = await wesleyContext.newPage();
  watchErrors(wesley);

  await step('Wesley entra no próprio navegador e vê a tarefa da Maria', async () => {
    await wesley.goto(LOGIN_BASE);
    await login(wesley, 'wesley@example.com', 'senha-do-wesley-123');
    await expectTitleOn(wesley, 'Central da agência');
    await wesley.locator('.central-head__hello', { hasText: ', Wesley.' }).waitFor();
    await wesley.goto(LOGIN_BASE + '#/tarefas');
    await wesley.getByText('Revisar contrato do cliente').waitFor();
  });

  await step('alteração do Wesley aparece para a Maria sem recarregar', async () => {
    await wesley.locator('tr', { hasText: 'Revisar contrato do cliente' }).locator('input[type=checkbox]').click();
    await wesley.locator('.toast', { hasText: 'Tarefa concluída.' }).waitFor();
    await maria.locator('.segmented__item', { hasText: 'Concluídas' }).click();
    await maria.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : null));
    await maria.evaluate(() => window.dispatchEvent(new Event('focus')));
    await maria.getByText('Revisar contrato do cliente').waitFor();
  });

  await step('tela Sistema mostra login ativo e esconde ações que apagam dados', async () => {
    await maria.goto(LOGIN_BASE + '#/sistema');
    await expectTitleOn(maria, 'Sistema');
    assert.match(await maria.locator('.integrations').innerText(), /Autenticação\s*\n?.*Ativa/s);
    assert.equal(await maria.getByRole('button', { name: 'Começar com base vazia' }).count(), 0);
  });

  await step('Maria troca a senha, sai e entra com a nova senha', async () => {
    await maria.locator('input[name=password]').fill('curta');
    await maria.locator('input[name=confirm]').fill('curta');
    await maria.getByRole('button', { name: 'Alterar senha' }).click();
    await maria.locator('.toast--error', { hasText: 'pelo menos 10 caracteres' }).waitFor();
    await maria.locator('input[name=password]').fill('nova-senha-maria-2026');
    await maria.locator('input[name=confirm]').fill('nova-senha-maria-2026');
    await maria.getByRole('button', { name: 'Alterar senha' }).click();
    await maria.locator('.toast', { hasText: 'Senha alterada' }).waitFor();
    await maria.locator('.profile__logout').click();
    await expectTitleOn(maria, 'Entrar');
    await maria.reload();
    await expectTitleOn(maria, 'Entrar');
    await login(maria, 'maria@example.com', 'senha-da-maria-123');
    await maria.locator('.auth-message--error').waitFor();
    await login(maria, 'maria@example.com', 'nova-senha-maria-2026');
    await expectTitleOn(maria, 'Sistema');
  });

  await mariaContext.close();
  await wesleyContext.close();

  assert.deepEqual(errors, [], 'erros no console do navegador');
  console.log(`\n${passed} verificações de navegação passaram, sem erros no console.`);
} catch (error) {
  if (errors.length) console.error('\nErros no console:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
  loginServer.kill();
  fakeSupabase.server.close();
}

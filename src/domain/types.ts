/**
 * Modelo de dados do Mawe OS.
 *
 * Estes tipos descrevem o "formato" de cada informação da agência. Eles são a
 * base para a futura migração a um banco de dados: cada interface principal
 * corresponde a uma tabela (users, opportunities, clients, projects, tasks...).
 */
import type { ISODate } from '../core/dates.ts';

export type ID = string;
/** Data e hora completas (ISO 8601), usada em registros e históricos. */
export type Timestamp = string;

// ---------------------------------------------------------------- Pessoas

export type Role = 'socio' | 'colaborador';

export interface User {
  id: ID;
  name: string;
  shortName: string;
  role: Role;
  title: string;
  /** Pessoa cadastrada só para receber tarefas (freelancer, ajudante): não faz login. */
  guest?: boolean;
}

// ---------------------------------------------------------------- Comercial

/**
 * Etapa do funil. As etapas são configuráveis pelos sócios (ficam em
 * `AppData.pipelineStages`); apenas `ganho` e `perdido` são fixas e finais.
 */
export type OpportunityStage = string;

export type Tone = 'neutral' | 'info' | 'progress' | 'warning' | 'success' | 'danger' | 'accent';

/**
 * De quem é a vez numa etapa do funil. Decide se o sistema cobra uma ação:
 * - `nossa_vez`: depende de vocês (pode ficar pendente);
 * - `vez_cliente`: vocês já fizeram a parte de vocês e esperam o cliente (nunca fica "atrasada");
 * - `pausado`: lead para depois (ex.: interessado no futuro), sem alerta nenhum.
 * As etapas finais (ganho e perdido) não usam esse campo.
 */
export type StageKind = 'nossa_vez' | 'vez_cliente' | 'pausado';

export interface PipelineStage {
  id: OpportunityStage;
  label: string;
  tone: Tone;
  kind?: StageKind;
  /**
   * Só em `vez_cliente`: depois de quantos dias sem resposta o sistema sugere
   * um follow-up. `0` = nunca sugere.
   */
  followUpDays?: number;
  /**
   * Cadência de follow-up: dias depois do primeiro contato sem resposta em que
   * cada follow-up vence (ex.: [3, 7, 15]). Quando existe, vale no lugar de `followUpDays`.
   */
  cadence?: number[];
  /** O que fazer nesta etapa (aparece no funil). */
  hint?: string;
}

export type ContactChannel = 'whatsapp' | 'audio' | 'ligacao' | 'visita' | 'instagram' | 'email' | 'outro';

/** Um contato com o lead: mensagem enviada por vocês ou resposta do cliente. */
export interface ContactLog {
  id: ID;
  date: ISODate;
  channel: ContactChannel;
  /** `enviado` = vocês falaram com o cliente; `recebido` = o cliente respondeu. */
  direction: 'enviado' | 'recebido';
  note: string;
  authorId: ID;
  at: Timestamp;
}

export interface HistoryEntry {
  id: ID;
  at: Timestamp;
  authorId: ID;
  text: string;
}

export interface ContactInfo {
  email?: string;
  phone?: string;
  instagram?: string;
  website?: string;
}

export interface Opportunity {
  id: ID;
  contactName: string;
  company: string;
  segment: string;
  source: string;
  contact: ContactInfo;
  stage: OpportunityStage;
  estimatedValue: number | null;
  nextAction: string;
  followUpDate: ISODate | null;
  /** Responsáveis (um ou mais). */
  ownerIds: ID[];
  notes: string;
  history: HistoryEntry[];
  clientId: ID | null;
  /** Dia em que o primeiro contato de prospecção foi feito (alimenta as metas). */
  contactedAt?: ISODate | null;
  /** Dia em que a empresa respondeu ao contato. */
  repliedAt?: ISODate | null;
  /** Todos os contatos feitos e respostas recebidas (alimenta os números do Comercial). */
  contactLog?: ContactLog[];
  /** Por que não fechou (categoria de "Motivos de perda"). */
  lostReason?: string | null;
  /** Dia em que entrou em Ganho ou Perdido. */
  closedAt?: ISODate | null;
  /** Recomeço da cadência ("Tentar de novo"): tentativas antes deste dia não contam. */
  cadenceFrom?: ISODate | null;
  /** Raio-x digital do lead (checklist que vira PDF para a abordagem). */
  raiox?: Raiox;
  createdAt: Timestamp;
  isDemo?: boolean;
}

// ---------------------------------------------------------------- Rotinas do mês

export type RoutineWhen = 'inicio' | 'fim';

export interface MonthlyRoutine {
  id: ID;
  /** O que fazer (ex.: "Enviar o relatório do site"). */
  title: string;
  /** `inicio` = dia 1; `fim` = último dia do mês. */
  when: RoutineWhen;
  /** Cliente ligado (vazio = rotina da agência). */
  clientId: ID | null;
  /** Responsáveis (vazio = agência toda). */
  ownerIds: ID[];
  /** Como fazer, em poucas linhas. */
  howTo: string;
  active: boolean;
  createdAt: Timestamp;
}

// ---------------------------------------------------------------- Raio-x do lead

export type RaioxStatus = 'tem' | 'incompleto' | 'nao_tem';

/** Um ponto do checklist (site, Google, Instagram...). */
export interface RaioxPoint {
  status: RaioxStatus | null;
  /** O que foi visto, em uma frase (vai para o PDF). */
  note: string;
}

export interface Raiox {
  /** Tipo de negócio (adapta os textos: "a clínica", "o restaurante"...). */
  businessType: string;
  /** Nome que aparece em destaque no PDF (padrão: nome da empresa). */
  displayName: string;
  /** Cidade (aparece na capa do PDF). */
  city: string;
  points: Record<string, RaioxPoint>;
  /** Itens sugeridos que a equipe tirou do PDF (dores, passos e frases). */
  excluded: string[];
  updatedAt: Timestamp;
  /** Dia em que o PDF foi enviado ao lead. */
  sentAt: ISODate | null;
}

// ---------------------------------------------------------------- Clientes

export type ContractStatus = 'proposta_enviada' | 'contrato_assinado' | 'em_andamento' | 'concluido' | 'pausado';

export interface Installment {
  id: ID;
  description: string;
  amount: number;
  dueDate: ISODate;
  paidAt: ISODate | null;
  method: string;
}

export interface ChecklistItem {
  id: ID;
  text: string;
  done: boolean;
}

/** Plano mensal contratado pelo cliente (ex.: Plano Essencial). Gera a cobrança de cada mês sozinho. */
export interface Subscription {
  id: ID;
  name: string;
  serviceId: ID | null;
  amount: number;
  /** Dia do mês do vencimento. */
  billingDay: number;
  /** Primeiro mês cobrado (AAAA-MM). */
  startMonth: string;
  /** Último mês cobrado (AAAA-MM). `null` = sem fim. */
  endMonth: string | null;
  active: boolean;
  createdAt: Timestamp;
}

/** Link útil do cliente (site, Google Meu Negócio, pasta de artes...). Nunca guarde senhas aqui. */
export interface ClientLink {
  id: ID;
  label: string;
  url: string;
}

export interface Client {
  id: ID;
  company: string;
  contactName: string;
  segment: string;
  contact: ContactInfo;
  city: string;
  contractStatus: ContractStatus;
  installments: Installment[];
  pendingItems: ChecklistItem[];
  nextStep: string;
  notes: string;
  subscriptions?: Subscription[];
  links?: ClientLink[];
  /** Domínio do site e quando renova (aparece no Foco de hoje 30 dias antes). */
  domain?: { name: string; renewsOn: ISODate | null } | null;
  /** Contatos de pós-venda já feitos (chave do marco → dia em que foi feito). */
  afterSales?: Record<string, ISODate>;
  /** Onboarding: passo do começo do projeto → dia em que foi feito. */
  onboarding?: Record<string, ISODate>;
  /** Respostas do briefing (id da pergunta → resposta). */
  briefing?: { answers: Record<string, string>; updatedAt: Timestamp | null } | null;
  /** Arquivos do cliente (logo, fotos, contrato assinado...). */
  files?: StoredFile[];
  /** Onde estão os acessos do cliente. Nunca guarda senhas. */
  accesses?: ClientAccess[];
  /** De onde o cliente veio (Google Maps, Instagram, Indicação...). */
  source?: string | null;
  /** Cliente que indicou este (quando veio por indicação). */
  referredBy?: ID | null;
  /** Quem indicou, quando não é cliente cadastrado. */
  referredByName?: string;
  /** Site do cliente acompanhado no Microsoft Clarity e os números de cada mês. */
  site?: SiteAnalytics | null;
  createdAt: Timestamp;
  isDemo?: boolean;
}

/** Arquivo guardado no Supabase Storage (ou, no protótipo, junto com os dados). */
export interface StoredFile {
  id: ID;
  name: string;
  type: string;
  size: number;
  /** Caminho no bucket `provas`. Vazio no protótipo local. */
  path: string;
  dataUrl?: string;
  category: string;
  uploadedAt: Timestamp;
  authorId: ID;
}

/** Acompanhamento do site do cliente (números anotados do Clarity). */
export interface SiteAnalytics {
  url: string;
  /** ID do projeto no Microsoft Clarity (ex.: k8x2abc). */
  clarityId: string;
  stats: SiteStat[];
}

/** Números de um mês do site (anotados à mão a partir do Clarity). */
export interface SiteStat {
  /** AAAA-MM */
  month: string;
  visits: number;
  /** Pessoas diferentes (usuários distintos). */
  people: number | null;
  whatsapp: number | null;
  instagram: number | null;
  phone: number | null;
  /** De onde vieram mais visitas (Google, Instagram, direto...). */
  topSource: string;
  /** Observação que vai no relatório do cliente. */
  notes: string;
}

/** Onde está o acesso de uma conta do cliente. A senha fica no gerenciador de senhas. */
export interface ClientAccess {
  id: ID;
  /** Domínio, Hospedagem, Instagram, E-mail... */
  service: string;
  /** E-mail ou usuário de login (opcional). */
  login: string;
  /** Onde a senha está guardada (ex.: "Bitwarden, pasta Clientes"). */
  whereSaved: string;
  /** Quem tem acesso (ex.: "Cliente e Maria"). */
  whoHasAccess: string;
  url: string;
  notes: string;
}

// ---------------------------------------------------------------- Contratos

export type ContractKind = 'site' | 'manutencao' | 'dominio' | 'hospedagem' | 'outro';

/** Contrato ou serviço com vencimento (site, manutenção, domínio...). */
export interface ContractRecord {
  id: ID;
  clientId: ID;
  title: string;
  kind: ContractKind;
  startDate: ISODate;
  /** `null` = sem data de fim. */
  endDate: ISODate | null;
  amount: number | null;
  recurrence: 'unico' | 'mensal' | 'anual';
  signed: boolean;
  /** Link do contrato assinado (Drive) ou do arquivo. */
  link: string;
  notes: string;
  createdAt: Timestamp;
  isDemo?: boolean;
}

// ---------------------------------------------------------------- Projetos

export type ProjectStatus =
  | 'planejamento'
  | 'em_andamento'
  | 'em_revisao'
  | 'aguardando_cliente'
  | 'publicado'
  | 'pausado';

export type StageStatus = 'pendente' | 'em_andamento' | 'concluida';

export interface ProductionStage {
  id: ID;
  name: string;
  status: StageStatus;
}

export type ProjectType = 'site' | 'plano_mensal' | 'pacote_conteudo' | 'sistema' | 'outro';

export interface ProjectLinks {
  repository: string;
  production: string;
  staging: string;
}

/** Campos usados por planos mensais, pacotes de conteúdo e outros serviços. */
export interface ProjectExtra {
  /** Pasta das artes (Drive, Canva). */
  artsFolder: string;
  /** Redes sociais do cliente (texto livre: @perfil, links). */
  social: string;
  /** Valor do plano/pacote. */
  amount: number | null;
  /** Dia do mês em que o plano vence. */
  billingDay: number | null;
}

export interface Project {
  id: ID;
  name: string;
  clientId: ID;
  /** Responsáveis (um ou mais). */
  ownerIds: ID[];
  status: ProjectStatus;
  startDate: ISODate;
  dueDate: ISODate;
  description: string;
  stages: ProductionStage[];
  checklist: ChecklistItem[];
  links: ProjectLinks;
  /** Tipo de trabalho. Dados antigos sem tipo são tratados como `site`. */
  type: ProjectType;
  extra: ProjectExtra;
  /** Plano mensal: mês de referência (AAAA-MM). */
  period?: string | null;
  /** Plano mensal: liga os meses de um mesmo plano (id do primeiro mês). */
  seriesId?: ID | null;
  /** Serviço do catálogo que originou o projeto, se houver. */
  serviceId?: ID | null;
  /** Dia em que o projeto foi marcado como publicado/entregue (base do pós-venda). */
  publishedAt?: ISODate | null;
  /** Horas trabalhadas no projeto. */
  timeLogs?: TimeLog[];
  /** Limites combinados com o cliente. Sem isso, vale o do serviço do catálogo. */
  limits?: ProjectLimits | null;
  /** Quantas artes já foram entregues neste projeto. */
  artsUsed?: number;
  /** Dia em que a prévia foi enviada ao cliente (espera a resposta dele). */
  previewSentAt?: ISODate | null;
  createdAt: Timestamp;
  isDemo?: boolean;
}

/** Quantas artes e rodadas de ajuste entram no projeto, e quanto custa o extra. */
export interface ProjectLimits {
  arts: number | null;
  revisions: number;
  extraArtPrice: number | null;
  extraRevisionPrice: number | null;
}

export interface TimeLog {
  id: ID;
  userId: ID;
  date: ISODate;
  minutes: number;
  note: string;
}

// ---------------------------------------------------------------- Financeiro

/** Quem pagou uma despesa: a conta da agência ou um sócio, do próprio bolso. */
export type Payer = 'agencia' | ID;

export interface FinanceEntry {
  id: ID;
  kind: 'entrada' | 'saida';
  description: string;
  amount: number;
  /** Vencimento (saída) ou data prevista (entrada). */
  dueDate: ISODate;
  /** Quando foi pago/recebido. `null` = a pagar / a receber. */
  paidAt: ISODate | null;
  category: string;
  paidBy: Payer;
  clientId: ID | null;
  /** Ocorrência gerada a partir de uma despesa recorrente. */
  recurringId: ID | null;
  /** Pagamento de um plano mensal de cliente (`Client.subscriptions`). */
  subscriptionId?: ID | null;
  notes: string;
  createdAt: Timestamp;
  isDemo?: boolean;
}

export interface RecurringExpense {
  id: ID;
  description: string;
  amount: number;
  category: string;
  frequency: 'mensal' | 'anual';
  /** Primeiro vencimento; os próximos repetem o mesmo dia. */
  startDate: ISODate;
  active: boolean;
  paidBy: Payer;
  createdAt: Timestamp;
  isDemo?: boolean;
}

/** Reserva (caixinha): parte do caixa separada para um fim, como ferramentas. */
export interface Reserve {
  id: ID;
  name: string;
  /** Quanto querem juntar (opcional). */
  goal: number | null;
  createdAt: Timestamp;
}

/** Dinheiro guardado (+) ou tirado (−) de uma reserva. Não sai da conta: só muda de "gaveta". */
export interface ReserveMove {
  id: ID;
  reserveId: ID;
  amount: number;
  date: ISODate;
  note: string;
  createdAt: Timestamp;
}

export interface FinanceData {
  entries: FinanceEntry[];
  recurring: RecurringExpense[];
  /** Quanto já havia na conta antes de começar a usar o sistema. */
  openingBalance?: { amount: number; date: ISODate } | null;
  reserves?: Reserve[];
  reserveMoves?: ReserveMove[];
}

// ---------------------------------------------------------------- Calendário de conteúdo

export type ContentStatus = 'ideia' | 'em_criacao' | 'aguardando_aprovacao' | 'aprovado' | 'postado';

export interface ContentItem {
  id: ID;
  title: string;
  /** `null` = conteúdo da própria MaweCreate. */
  clientId: ID | null;
  projectId: ID | null;
  date: ISODate;
  time: string;
  network: string;
  format: string;
  caption: string;
  artLink: string;
  notes: string;
  status: ContentStatus;
  createdAt: Timestamp;
  isDemo?: boolean;
}

// ---------------------------------------------------------------- Tráfego pago

export interface Campaign {
  id: ID;
  name: string;
  /** `null` = campanha da própria MaweCreate. */
  clientId: ID | null;
  platform: string;
  objective: string;
  startDate: ISODate;
  endDate: ISODate | null;
  budget: number | null;
  spent: number | null;
  reach: number | null;
  clicks: number | null;
  results: number | null;
  learnings: string;
  createdAt: Timestamp;
  isDemo?: boolean;
}

// ---------------------------------------------------------------- Serviços e preços

/** Id de uma categoria de serviço (as categorias são editáveis em Categorias). */
export type ServiceCategory = string;

export interface Service {
  id: ID;
  name: string;
  category: ServiceCategory;
  includes: string;
  price: number;
  billing: 'unico' | 'mensal';
  /** Prazo médio de entrega, em dias úteis. */
  deliveryDays: number | null;
  active: boolean;
  /** Preço promocional (ex.: Black Friday) e até quando vale. */
  promoPrice?: number | null;
  promoUntil?: ISODate | null;
  promoLabel?: string;
  /** Pacote: serviços do catálogo que vêm juntos. */
  packageItems?: ID[];
  /** Quantas artes entram no serviço (`null` = o serviço não tem artes). */
  includedArts?: number | null;
  /** Quantas rodadas de ajuste entram no serviço (`null` = usa o padrão, 2). */
  includedRevisions?: number | null;
  /** Preço de cada arte além das incluídas. */
  extraArtPrice?: number | null;
  /** Preço de cada rodada de ajuste além das incluídas. */
  extraRevisionPrice?: number | null;
  isDemo?: boolean;
}

// ---------------------------------------------------------------- Propostas

export type ProposalStatus = 'rascunho' | 'enviada' | 'aceita' | 'recusada';

export interface ProposalItem {
  id: ID;
  serviceId: ID | null;
  name: string;
  category: ServiceCategory;
  price: number;
  billing: 'unico' | 'mensal';
  quantity: number;
}

export interface Proposal {
  id: ID;
  title: string;
  /** Para quem é: um cliente já cadastrado ou uma oportunidade do funil. */
  clientId: ID | null;
  opportunityId: ID | null;
  items: ProposalItem[];
  status: ProposalStatus;
  sentAt: ISODate | null;
  decidedAt: ISODate | null;
  validUntil: ISODate | null;
  notes: string;
  /** Contrato: link do PDF assinado (Drive), início e forma de pagamento. */
  contractLink: string;
  startDate: ISODate | null;
  paymentTerms: string;
  /** Dados extras usados só para gerar o contrato em PDF. */
  contract?: ContractInfo | null;
  projectIds: ID[];
  createdBy: ID;
  createdAt: Timestamp;
  isDemo?: boolean;
}

/** Dados do contratante que só aparecem no contrato (não ficam na ficha do cliente). */
export interface ContractInfo {
  clientDocument: string;
  clientAddress: string;
  /** O que o site terá (seções ou páginas). */
  scope: string;
  /** Prazo em dias úteis depois de receber os materiais. */
  deliveryDays: number | null;
}

// ---------------------------------------------------------------- Metas

export interface MonthlyGoals {
  revenue: number | null;
  newClients: number | null;
  contacts: number | null;
  proposalsSent: number | null;
  proposalsAccepted: number | null;
  /** Meta diária de contatos de prospecção (por dia útil). */
  dailyContacts?: number | null;
  /** Posts no Instagram da Mawe no mês. */
  posts?: number | null;
}

// ---------------------------------------------------------------- Categorias

/** Listas que os sócios podem editar. */
export type CategoryGroup = 'servico' | 'despesa' | 'receita' | 'origem' | 'segmento' | 'motivo_perda';

export interface Category {
  id: ID;
  label: string;
  tone: Tone;
  /** Arquivada: some das opções, mas os registros antigos continuam com ela. */
  archived?: boolean;
}

// ---------------------------------------------------------------- Atividade

/** Registro do que cada pessoa fez no sistema ("Maria registrou contato com X"). */
export interface ActivityEntry {
  id: ID;
  at: Timestamp;
  userId: ID;
  text: string;
  href: string;
}

// ---------------------------------------------------------------- Tarefas

export type TaskStatus = 'a_fazer' | 'em_andamento' | 'em_revisao' | 'concluida';
export type Priority = 'alta' | 'media' | 'baixa';

export interface RelatedRef {
  type: 'project' | 'opportunity' | 'client';
  id: ID;
}

export interface Task {
  id: ID;
  title: string;
  description: string;
  /** Responsáveis (um ou mais). */
  assigneeIds: ID[];
  priority: Priority;
  status: TaskStatus;
  dueDate: ISODate | null;
  related: RelatedRef | null;
  createdBy: ID;
  createdAt: Timestamp;
  completedAt: Timestamp | null;
  isDemo?: boolean;
}

// ---------------------------------------------------------------- Biblioteca e decisões

export type LibraryCategory = 'mensagem' | 'proposta' | 'checklist' | 'processo';

/** Grupo das mensagens prontas (filtro dentro de Mensagens). */
export type MessageGroup = 'situacao' | 'followup' | 'objecoes' | 'precificacao';

/**
 * Momento em que o sistema sugere a mensagem sozinho (ex.: no "Quem chamar
 * hoje" ou no projeto). Vazio = só aparece na lista.
 */
export type MessageStep =
  | 'abordagem'
  | 'followup_1'
  | 'followup_2'
  | 'followup_3'
  | 'encerramento'
  | 'tentar'
  | 'previa_sumiu'
  | 'pagamento_final'
  | 'extra'
  | 'depoimento';

export interface LibraryItem {
  id: ID;
  category: LibraryCategory;
  title: string;
  summary: string;
  /** Texto da Opção 1. */
  content: string;
  /** Opções 2 e 3 (outras versões do mesmo texto, para escolher o tom). */
  options?: string[];
  group?: MessageGroup | null;
  step?: MessageStep | null;
  authorId: ID;
  updatedAt: Timestamp;
  isDemo?: boolean;
}

/** Decisão importante. Sem `projectId`, é uma decisão da agência como um todo. */
export interface Decision {
  id: ID;
  date: ISODate;
  authorId: ID;
  title: string;
  context: string;
  projectId: ID | null;
  isDemo?: boolean;
}

// ---------------------------------------------------------------- Processos

/**
 * Uma etapa do jeito de trabalhar da agência (o "manual"). Serve para treinar
 * quem entrar na equipe e aparece dentro dos projetos quando ligada a uma
 * etapa de produção.
 */
export interface ProcessStep {
  id: ID;
  /** Área do processo (ex.: Prospecção, Produção, Pós-venda). */
  area: string;
  /** Ordem dentro da área. */
  order: number;
  title: string;
  /** Para que serve esta etapa. */
  goal: string;
  /** Quem faz (texto livre: "Maria", "Quem revisa"...). */
  owner: string;
  /** Quanto tempo leva. */
  duration: string;
  /** Passo a passo, na ordem. */
  steps: string[];
  tips: string;
  /** Nome da etapa de produção dos projetos em que este processo aparece. */
  stageName: string | null;
  authorId: ID;
  updatedAt: Timestamp;
}

// ---------------------------------------------------------------- Aprovações

export type ApprovalKind = 'briefing' | 'proposta' | 'contrato' | 'pagamento' | 'previa' | 'alteracao' | 'entrega' | 'depoimento' | 'outro';

/** Print ou PDF que prova a aprovação. */
export interface ApprovalProof {
  /** Caminho no armazenamento do Supabase (bucket `provas`). Vazio no protótipo local. */
  path: string;
  name: string;
  type: string;
  size: number;
  /** Só no protótipo local: o arquivo (reduzido) fica junto com os dados. */
  dataUrl?: string;
}

/** Registro de algo que o cliente aprovou ou pediu, com a prova. */
export interface Approval {
  id: ID;
  kind: ApprovalKind;
  clientId: ID | null;
  projectId: ID | null;
  proposalId: ID | null;
  date: ISODate;
  /** Por onde o cliente respondeu (WhatsApp, e-mail...). */
  channel: string;
  summary: string;
  /** O que o cliente escreveu, copiado da conversa. */
  quote: string;
  link: string;
  proof: ApprovalProof | null;
  authorId: ID;
  createdAt: Timestamp;
  isDemo?: boolean;
}

// ---------------------------------------------------------------- Agência e rotina

/** Dados da agência usados nos documentos (proposta, contrato, manual do site). */
export interface AgencyProfile {
  name: string;
  responsible: string;
  /** CPF ou CNPJ (vai no contrato). */
  document: string;
  /** Cidade do foro do contrato. */
  city: string;
  pix: string;
  whatsapp: string;
  email: string;
  instagram: string;
  website: string;
  /** Como o pagamento costuma ser combinado (aparece na proposta e no contrato). */
  paymentTerms: string;
  /** Texto sobre hospedagem que entra no contrato. */
  hostingNote: string;
}

export interface DailyPriority {
  text: string;
  done: boolean;
}

/** O dia da equipe: 3 prioridades de cada pessoa e o alinhamento da noite. */
export interface DailyNote {
  priorities: Record<ID, DailyPriority[]>;
  alignment: { happened: string; blocked: string; tomorrow: string; doneAt: Timestamp | null };
}

// ---------------------------------------------------------------- Central da equipe

export type NoteColor = 'creme' | 'rosa' | 'verde' | 'azul' | 'amarelo';

export interface Note {
  id: ID;
  title: string;
  text: string;
  color: NoteColor;
  pinned: boolean;
  /** Só aparece para quem escreveu (continua guardada junto com os dados da agência). */
  private: boolean;
  authorId: ID;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ChatMessage {
  id: ID;
  authorId: ID;
  text: string;
  at: Timestamp;
  related: RelatedRef | null;
}

export type IdeaStatus = 'ideia' | 'fazendo' | 'feito';

/** Ideia ou projeto interno da própria agência (quadro do Planejamento). */
export interface AgencyIdea {
  id: ID;
  title: string;
  notes: string;
  status: IdeaStatus;
  ownerIds: ID[];
  authorId: ID;
  createdAt: Timestamp;
}

export interface WeekGoal {
  id: ID;
  /** Segunda-feira da semana. */
  weekStart: ISODate;
  text: string;
  done: boolean;
  ownerId: ID | null;
}

export type PostStatus = 'ideia' | 'gravando' | 'agendado' | 'postado';

/** Ideia de post para o Instagram da Mawe. */
export interface PostIdea {
  id: ID;
  title: string;
  format: string;
  notes: string;
  status: PostStatus;
  date: ISODate | null;
  authorId: ID;
  createdAt: Timestamp;
}

/** Números do Instagram da Mawe num mês (anotados à mão). */
export interface InstagramStat {
  /** AAAA-MM */
  month: string;
  followers: number;
  reach: number | null;
  messages: number | null;
}

/** Case de portfólio: antes e depois de um trabalho entregue. */
export interface PortfolioCase {
  id: ID;
  title: string;
  clientId: ID | null;
  projectId: ID | null;
  before: string;
  after: string;
  result: string;
  link: string;
  status: 'rascunho' | 'pronto' | 'postado';
  createdAt: Timestamp;
  isDemo?: boolean;
}

/** Link do portfólio (demo ou site pronto) para mandar na prospecção. */
export interface PortfolioLink {
  id: ID;
  title: string;
  url: string;
  kind: 'demo' | 'cliente' | 'agencia';
  /** Nicho (barbearia, hamburgueria...). */
  niche: string;
}

/** Como o dinheiro que entra é dividido (porcentagens). */
export interface MoneySplit {
  agency: number;
  taxes: number;
  partners: Record<ID, number>;
}

/** Progresso de cada pessoa nos processos (treinamento). */
export type TrainingProgress = Record<ID, Record<ID, { readAt: Timestamp | null; soloAt: Timestamp | null }>>;

// ---------------------------------------------------------------- Rotina de prospecção

/** Tarefas que se repetem todo dia na prospecção e os critérios de um bom lead. */
export interface ProspectRoutine {
  tasks: Array<{ id: ID; text: string }>;
  criteria: string[];
  /** Dia → tarefas feitas naquele dia. Guarda só os últimos 30 dias. */
  done: Record<ISODate, ID[]>;
}

// ---------------------------------------------------------------- Banco de conteúdo

export type ContentBankKind = 'story' | 'legenda' | 'arte' | 'foto';

/** Texto, arte ou foto pronta para postar no Instagram da Mawe. */
export interface ContentBankItem {
  id: ID;
  kind: ContentBankKind;
  /** Tema (Agência, Bastidores, Dica, Portfólio...). */
  theme: string;
  title: string;
  /** Texto do story ou da legenda (nas imagens, a legenda sugerida). */
  text: string;
  /** Imagem guardada (artes e fotos). */
  file: StoredFile | null;
  /** Última vez que foi postado. */
  usedAt: ISODate | null;
  authorId: ID;
  createdAt: Timestamp;
}

// ---------------------------------------------------------------- Aprendizados

/** Um aprendizado de curso (ou da prática), organizado por tema. */
export interface Learning {
  id: ID;
  theme: string;
  title: string;
  text: string;
  /** Como colocar em prática na agência. */
  howToApply: string;
  /** De onde veio (curso, aula, livro...). */
  source: string;
  /** Dia em que foi colocado em prática. */
  appliedAt: ISODate | null;
  authorId: ID;
  createdAt: Timestamp;
}

// ---------------------------------------------------------------- Agentes

export type AgentId = 'coordenador' | 'comercial' | 'organizacao' | 'tecnico';

export interface ConversationMessage {
  id: ID;
  /** `user` = escrito por uma pessoa; `system` = aviso do próprio Mawe OS (nunca IA). */
  role: 'user' | 'system';
  authorId: ID | null;
  text: string;
  at: Timestamp;
  routing?: { agentId: AgentId; matched: string[] } | null;
}

export interface Conversation {
  agentId: AgentId;
  messages: ConversationMessage[];
}

// ---------------------------------------------------------------- Raiz

export interface AppData {
  schemaVersion: number;
  users: User[];
  opportunities: Opportunity[];
  clients: Client[];
  projects: Project[];
  tasks: Task[];
  library: LibraryItem[];
  decisions: Decision[];
  conversations: Conversation[];
  /** Etapas do funil comercial, na ordem. `ganho` e `perdido` ficam sempre no fim. */
  pipelineStages: PipelineStage[];
  finance: FinanceData;
  contents: ContentItem[];
  campaigns: Campaign[];
  services: Service[];
  proposals: Proposal[];
  /** Metas por mês (chave AAAA-MM). */
  goals: Record<string, MonthlyGoals>;
  /** Categorias editáveis (serviços, despesas, origens dos leads...). */
  categories?: Record<CategoryGroup, Category[]>;
  /** Últimas ações da equipe (as mais recentes no fim). */
  activity?: ActivityEntry[];
  /** Manual de processos da agência. */
  processes?: ProcessStep[];
  /** Aprovações dos clientes, com prova. */
  approvals?: Approval[];
  /** Dados da agência usados nos documentos. */
  agency?: AgencyProfile;
  /** Prioridades e alinhamento de cada dia (chave AAAA-MM-DD). Guarda só os últimos 60 dias. */
  daily?: Record<string, DailyNote>;
  contracts?: ContractRecord[];
  notes?: Note[];
  chat?: ChatMessage[];
  /** Até quando cada pessoa leu o chat. */
  chatRead?: Record<ID, Timestamp>;
  ideas?: AgencyIdea[];
  weekGoals?: WeekGoal[];
  postIdeas?: PostIdea[];
  instagramStats?: InstagramStat[];
  cases?: PortfolioCase[];
  portfolioLinks?: PortfolioLink[];
  moneySplit?: MoneySplit | null;
  training?: TrainingProgress;
  /** Cronômetro de horas ligado (pessoa → projeto e início). */
  timers?: Record<ID, { projectId: ID; startedAt: Timestamp }>;
  /** Perguntas do briefing (editáveis). */
  briefingQuestions?: Array<{ id: ID; text: string }>;
  /** Tarefas diárias e critérios da prospecção. */
  prospectRoutine?: ProspectRoutine;
  /** Stories, legendas, artes e fotos prontas para postar. */
  contentBank?: ContentBankItem[];
  /** Aprendizados dos cursos, por tema. */
  learnings?: Learning[];
  /** Rotinas do mês (dia 1 ou último dia): relatórios, cobranças, revisões... */
  monthlyRoutines?: MonthlyRoutine[];
  /** Rotinas feitas em cada mês (chave: id da rotina + ":" + AAAA-MM). */
  monthlyDone?: Record<string, Timestamp>;
  meta: {
    /** `demo` = dados fictícios carregados; `empty` = base limpa para uso real local. */
    dataset: 'demo' | 'empty';
    createdAt: Timestamp;
    /** Ajustes únicos já aplicados aos dados (cada um roda uma vez só). */
    migrations?: string[];
  };
}

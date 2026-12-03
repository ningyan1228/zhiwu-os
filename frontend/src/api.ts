import type { ApplicationDiscoveryQuery, ApplicationDiscoveryTask, ApplicationDiscoveryWorkspace, CrawlSource, Customer, CustomerLead, DailyLog, DevelopmentCampaign, DevelopmentWorkspace, DiscoveryQuery, DomainBlock, EmailSync, Followup, ImportApplyResult, ImportBatch, ImportPreviewResult, LeadDiscoveryRun, LeadSearchTask, MailAiFactCard, MailboxAccount, MailEmail, MailReplyDraft, ManualPlusImportResult, ManualPlusPacket, OutreachDraft, Product, ProductCustomerRelation, ProductKeyword, Project, Quote, SalesOrder, StrictLeadImportResult, Supplier, SupplierContact, SupplierDocument, SupplierFollowup, SupplierInsight, SupplierProduct, SupplierProjectLink, SupplierRfq, Task, TdsApplication, TdsDocument, TdsPreset, TimelineEvent, TradeCommitment, WorkspaceMember } from './types'

import type { ArchivedFollowup, ArchivedProduct, ArchiveChange } from './types'

const apiBaseUrl = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? 'https://zhiwu-os-api.gjsx.uno' : 'http://localhost:8000')

function token() {
  const value = sessionStorage.getItem('zhiwu-access-token')
  if (!value) throw new Error('登录已失效，请重新登录。')
  return value
}

async function timedFetch(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 25000) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(input, { ...init, signal: controller.signal })
    const body = await response.arrayBuffer()
    return new Response(response.status===204 ? null : body, {status:response.status,statusText:response.statusText,headers:response.headers})
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw new Error('请求超时，未确认保存结果。请先刷新核对，避免重复新增。')
    throw error
  } finally {
    window.clearTimeout(timer)
  }
}

async function request<T>(path: string, init: RequestInit = {}) {
  const response = await timedFetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}`, ...init.headers },
  })
  if (response.status === 401) {
    // A password reset or expired Supabase session must never leave the UI
    // showing seed/demo data as though the user were still authenticated.
    localStorage.removeItem('sb-lyozybqqgwnohqjtzmpx-auth-token')
    window.dispatchEvent(new Event('workspace-signout'))
    sessionStorage.removeItem('zhiwu-access-token')
    window.location.reload()
    throw new Error('登录会话已失效，请重新登录。')
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string } | null
    throw new Error(Array.isArray(body?.detail) ? body.detail.map((e: {loc?: string[]; msg?: string}) => `${e.loc?.slice(1).join('.') || '字段'}：${e.msg || '格式错误'}`).join('；') : body?.detail || '保存失败，请稍后重试。')
  }
  return response.json() as Promise<T>
}

async function publicRequest<T>(path: string, init: RequestInit = {}) {
  const response = await timedFetch(`${apiBaseUrl}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } })
  if (!response.ok) throw new Error('请求失败，请稍后重试。')
  return response.json() as Promise<T>
}

async function upload<T>(path: string, body: FormData) {
  const response = await fetch(`${apiBaseUrl}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token()}` }, body })
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null
    throw new Error(payload?.detail || '文件上传失败，请稍后重试。')
  }
  return response.json() as Promise<T>
}

async function download(path: string, filename: string) {
  const response = await fetch(`${apiBaseUrl}${path}`, { headers: { Authorization: `Bearer ${token()}` } })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string } | null
    throw new Error(body?.detail || '导出失败，请稍后重试。')
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

const asCustomer = (item: Customer): Customer => ({ ...item, whatsapp: item.whatsapp || '—', product_interest: item.product_interest || '—', last_contact_date: item.last_contact_date || '—', next_followup_date: item.next_followup_date || '—', notes: item.notes || '暂无备注', customer_summary: item.customer_summary || '待补充客户画像。', customer_background: item.customer_background || '待补充客户背景。', customer_need: item.customer_need || item.product_interest || '待确认客户需求。', important_notes: item.important_notes || '暂无特别注意事项。', customer_value: item.customer_value || 3, customer_tags: item.customer_tags || [], industry: item.industry || '待确认行业' })
const asProduct = (item: Product): Product => ({ ...item, category: item.category || '未分类', application: item.application || '—', description: item.description || '暂无描述', notes: item.notes || '', technical_keywords: item.technical_keywords || [], confirmed_applications: item.confirmed_applications || [], target_industries: item.target_industries || [], target_company_types: item.target_company_types || [], exclusion_rules: item.exclusion_rules || [], evidence_urls: item.evidence_urls || [], profile_status: item.profile_status || '草稿' })
const asFollowup = (item: Followup): Followup => ({ ...item, next_action: item.next_action || '', status: item.status || 'Open' })
const asProject = (item: Project): Project => ({ ...item, application: item.application || '应用待确认', notes: item.notes || '' })
const asQuote = (item: Quote): Quote => ({ ...item, currency: item.currency || 'USD', quantity: item.quantity || '待确认', status: item.status || '草稿', version: item.version || 1, internal_supplier_quote_refs: item.internal_supplier_quote_refs || [], internal_technical_document_refs: item.internal_technical_document_refs || [] })
const asMailEmail = (item: MailEmail): MailEmail => ({ ...item, subject: item.subject || '(无主题)', content_preview: item.content_preview || '', attachment_count: item.attachment_count || 0, status: item.status || 'unread', category: item.category || 'customer_inquiry' })
const asTask = (item: Task): Task => ({ ...item, description: item.description || '', start_time: item.start_time || null, end_time: item.end_time || null, status: item.status || 'Pending', category: item.category || '外贸', priority: item.priority || 'normal' })

export const api = {
  reminders: () => request<import('./followupModel').ReminderSnapshot>('/api/followup-reminders',{cache:'no-store'}).then(data=>({...data,customers:data.customers.map(c=>({...c,...asCustomer(c)}))})),
  saveReminder: (payload: Record<string,unknown>) => request('/api/followup-reminders/save',{method:'POST',body:JSON.stringify(payload)}),
  onlineRecords: (resource:string) => request<Record<string, any>[]>(`/api/online-records/${resource}`),
  editOnlineRecord: <T = Record<string, any>>(resource:string,id:string,changes:Record<string,unknown>,expected:Record<string,unknown>) => request<T>(`/api/online-records/${resource}/${id}`,{method:'PATCH',body:JSON.stringify({changes,expected})}),
  customers: () => request<Customer[]>('/api/customers').then(rows => rows.map(asCustomer)),
  archivedCustomers: () => request<{id:string;company_name:string;contact_person:string;archived_at:string}[]>('/api/archived-customers'),
  archiveCustomer: (id:string,archived:boolean) => request<Customer>(`/api/customers/${id}/archive`,{method:'POST',body:JSON.stringify({archived})}),
  workspaceMembers: () => request<WorkspaceMember[]>('/api/workspace-members'),
  createCustomer: (payload: Omit<Customer, 'id' | 'created_at' | 'last_contact_date'>) => request<Customer[]>('/api/customers', { method: 'POST', body: JSON.stringify(payload) }).then(rows => asCustomer(rows[0])),
  products: () => request<Product[]>('/api/products').then(rows => rows.map(asProduct)),
  archivedProducts: () => request<ArchivedProduct[]>('/api/archived-products'),
  archiveProduct: (id: string, change: ArchiveChange & { primary_id?: string }) => request<Product>(`/api/products/${id}/archive`, { method: 'POST', body: JSON.stringify(change) }),
  archivedFollowups: (customerId: string) => request<ArchivedFollowup[]>(`/api/followups/customers/${customerId}/archived`),
  archiveFollowup: (id: string, change: ArchiveChange) => request<Followup>(`/api/followups/${id}/archive`, { method: 'POST', body: JSON.stringify(change) }),
  createProduct: (payload: Omit<Product, 'id'>) => request<Product[]>('/api/products', { method: 'POST', body: JSON.stringify(payload) }).then(rows => asProduct(rows[0])),
  updateProduct: (id: string, payload: Omit<Product, 'id'>) => request<Product>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }).then(asProduct),
  productCustomerRelations: () => request<ProductCustomerRelation[]>('/api/product-customer-relations'),
  linkProductCustomer: (productId: string, customerId: string) => request<ProductCustomerRelation>(`/api/products/${productId}/customers`, { method: 'POST', body: JSON.stringify({ customer_id: customerId }) }),
  saveCustomerLocation: (c: Customer, notes: string) => request<Customer[]>(`/api/customers/${c.id}`, { method: 'PATCH', body: JSON.stringify({company_name:c.company_name,country:c.country,contact_person:c.contact_person,notes}) }),
  updateCustomer: (id: string, payload: Partial<Omit<Customer, 'id' | 'created_at' | 'last_contact_date'>>) => request<Customer[]>(`/api/customers/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }).then(rows => asCustomer(rows[0])),
  followups: () => request<Followup[]>('/api/followups').then(rows => rows.map(asFollowup)),
  createFollowup: (payload: Omit<Followup, 'id'>) => request<Followup[]>('/api/followups', { method: 'POST', body: JSON.stringify(payload) }).then(rows => asFollowup(rows[0])),
  tradeCommitments: () => request<TradeCommitment[]>('/api/trade-commitments'),
  createTradeCommitment: (payload: Omit<TradeCommitment, 'id' | 'created_at' | 'updated_at' | 'completed_at'> & { create_task?: boolean }) => request<TradeCommitment>('/api/trade-commitments', { method: 'POST', body: JSON.stringify(payload) }),
  updateTradeCommitment: (id: string, payload: Partial<Omit<TradeCommitment, 'id' | 'customer_id' | 'created_at' | 'updated_at'>>) => request<TradeCommitment>(`/api/trade-commitments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  projects: () => request<Project[]>('/api/projects',{cache:'no-store'}).then(rows => rows.map(asProject)),
  createProject: (payload: Omit<Project, 'id'>) => request<Project[]>('/api/projects', { method: 'POST', body: JSON.stringify(payload) }).then(rows => asProject(rows[0])),
  updateProject: (id: string, payload: Omit<Project, 'id' | 'customer_id' | 'created_at'>) => request<Project[]>(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }).then(rows => asProject(rows[0])),
  quotes: () => request<Quote[]>('/api/quotes').then(rows => rows.map(asQuote)),
  createQuote: (payload: Omit<Quote, 'id'>) => request<Quote[]>('/api/quotes', { method: 'POST', body: JSON.stringify(payload) }).then(rows => asQuote(rows[0])),
  updateQuote: (id: string, payload: Partial<Omit<Quote, 'id' | 'customer_id' | 'quote_number' | 'version' | 'created_at' | 'updated_at'>>) => request<Quote | Quote[]>(`/api/quotes/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }).then(result => { const row=Array.isArray(result)?result[0]:result; if(!row||row.id!==id)throw new Error('报价返回格式异常，请刷新核对保存结果。'); return asQuote(row) }),
  createQuoteRevision: (id: string) => request<Quote[]> (`/api/quotes/${id}/revisions`, { method: 'POST' }).then(rows => asQuote(rows[0])),
  quoteMailDrafts: () => request<{ created: number; skipped: number; quotes: Quote[]; message: string }>('/api/quotes/import-mail-drafts', { method: 'POST' }),
  orders: () => request<SalesOrder[]>('/api/orders'),
  convertQuoteToOrder: (id: string) => request<SalesOrder>(`/api/quotes/${id}/convert-order`, { method: 'POST' }),
  suppliers: () => request<Supplier[]>('/api/suppliers?limit=500'),
  supplierInsights: () => request<SupplierInsight[]>('/api/supplier-insights'),
  createSupplier: (payload: Omit<Supplier, 'id' | 'created_at'>) => request<Supplier>('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplier: (id: string, payload: Omit<Supplier, 'id' | 'created_at'>) => request<Supplier>(`/api/suppliers/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteSupplier: (id: string) => request<{ deleted: boolean; supplier_id: string; linked_projects: number; rfqs: number; message: string }>(`/api/suppliers/${id}`, { method: 'DELETE' }),
  supplierContacts: (supplierId: string) => request<SupplierContact[]>(`/api/suppliers/${supplierId}/contacts`),
  createSupplierContact: (payload: Omit<SupplierContact, 'id' | 'created_at'>) => request<SupplierContact>('/api/supplier-contacts', { method: 'POST', body: JSON.stringify(payload) }),
  supplierProducts: (supplierId: string) => request<SupplierProduct[]>(`/api/suppliers/${supplierId}/products`),
  createSupplierProduct: (payload: Omit<SupplierProduct, 'id' | 'created_at'>) => request<SupplierProduct>('/api/supplier-products', { method: 'POST', body: JSON.stringify(payload) }),
  supplierFollowups: (supplierId: string) => request<SupplierFollowup[]>(`/api/suppliers/${supplierId}/followups`),
  createSupplierFollowup: (payload: Omit<SupplierFollowup, 'id' | 'created_at'> & { create_task: boolean }) => request<{ followup: SupplierFollowup; supplier: Supplier; task: Task | null }>('/api/supplier-followups', { method: 'POST', body: JSON.stringify(payload) }),
  supplierProjectLinks: (filters: { project_id?: string; supplier_id?: string } = {}) => { const params = new URLSearchParams(filters as Record<string, string>); return request<SupplierProjectLink[]>(`/api/supplier-project-links${params.size ? `?${params}` : ''}`) },
  createSupplierProjectLink: (payload: Omit<SupplierProjectLink, 'id' | 'created_at'>) => request<SupplierProjectLink>('/api/supplier-project-links', { method: 'POST', body: JSON.stringify(payload) }),
  supplierRfqs: (filters: { supplier_id?: string; project_id?: string } = {}) => { const params = new URLSearchParams(filters as Record<string, string>); return request<SupplierRfq[]>(`/api/supplier-rfqs${params.size ? `?${params}` : ''}`) },
  createSupplierRfq: (payload: Omit<SupplierRfq, 'id' | 'rfq_number' | 'created_date' | 'created_at'>) => request<SupplierRfq>('/api/supplier-rfqs', { method: 'POST', body: JSON.stringify(payload) }),
  supplierDocuments: (supplierId: string) => request<SupplierDocument[]>(`/api/suppliers/${supplierId}/documents`),
  uploadSupplierDocument: (payload: { supplier_id: string; document_type: SupplierDocument['document_type']; file: File; supplier_product_id?: string; project_id?: string; rfq_id?: string; source?: string; internal_notes?: string }) => { const form = new FormData(); Object.entries(payload).forEach(([key, value]) => { if (value !== undefined && value !== null) form.append(key, value as string | Blob) }); return upload<SupplierDocument>('/api/supplier-documents', form) },
  supplierDocumentPreview: (documentId: string) => request<{ url: string; file_name: string; mime_type?: string | null }>(`/api/supplier-documents/${documentId}/preview`),
  seedDemo: () => request<{ seeded: boolean }>('/api/demo/seed', { method: 'POST' }),
  updatePassword: (password: string, recoveryToken?: string) => recoveryToken
    ? publicRequest<{ updated: boolean }>('/api/auth/update-password', { method: 'POST', headers: { Authorization: `Bearer ${recoveryToken}` }, body: JSON.stringify({ password }) })
    : request<{ updated: boolean }>('/api/auth/update-password', { method: 'POST', body: JSON.stringify({ password }) }),
  requestPasswordRecovery: (email: string) => publicRequest<{ sent: boolean }>('/api/auth/recover', { method: 'POST', body: JSON.stringify({ email }) }),
  // The Mail Center metrics must reflect the full mailbox rather than the
  // API's old first-page default of 100 records.
  emails: () => request<MailEmail[]>('/api/emails?limit=500').then(rows => rows.map(asMailEmail)),
  email: (id: string) => request<MailEmail>(`/api/emails/${encodeURIComponent(id)}`).then(asMailEmail),
  dailyEmailActivity: (before?: string, days=14) => request<import('./types').MailActivityDay>(`/api/email-activity?days=${days}${before? '&before='+encodeURIComponent(before):''}`,{cache:'no-store'}),
  customerEmailActivity: (id: string, offset=0) => request<import('./types').MailActivityItem[]>(`/api/email-activity/customer/${encodeURIComponent(id)}?offset=${offset}`,{cache:'no-store'}),
  mailbox: () => request<MailboxAccount>('/api/mailbox'),
  unlinkedEmails: () => request<MailEmail[]>('/api/emails/unlinked').then(rows => rows.map(asMailEmail)),
  emailSync: () => request<EmailSync>('/api/email-sync'),
  createFollowupFromEmail: (id: string, payload: { content?: string; next_action?: string }) => request<Followup>(`/api/emails/${id}/followups`, { method: 'POST', body: JSON.stringify(payload) }).then(asFollowup),
  updateCrmFromEmail: (id: string, payload: { customer_id: string; project_id?: string; product_id?: string; customer_stage: Customer['customer_stage']; next_action: string; followup_date: string; notes: string; create_task: boolean; task_date?: string }) => request<{ email: MailEmail; customer: Customer; project: Project | null; followup: Followup; task: Task | null }>(`/api/emails/${id}/update-crm`, { method: 'POST', body: JSON.stringify(payload) }).then(result => ({ ...result, email: asMailEmail(result.email), customer: asCustomer(result.customer), project: result.project ? asProject(result.project) : null, followup: asFollowup(result.followup), task: result.task ? asTask(result.task) : null })),
  emailAiFactCard: (id: string) => request<MailAiFactCard | null>(`/api/emails/${id}/ai-fact-card`),
  emailAiFactCards: (ids: string[]) => ids.length ? request<MailAiFactCard[]>(`/api/mail-ai-fact-cards?email_ids=${encodeURIComponent(ids.join(','))}`) : Promise.resolve([]),
  generateEmailAiFactCard: (id: string) => request<MailAiFactCard>(`/api/emails/${id}/ai-fact-card`, { method: 'POST' }),
  generateEmailReplyDraft: (id: string, purpose?: string) => request<MailReplyDraft>(`/api/emails/${id}/reply-draft`, { method: 'POST', body: JSON.stringify({ purpose: purpose || null }) }),
  reviewEmailAiFactCard: (id: string, status: '待审核' | '已忽略', review_note?: string) => request<MailAiFactCard>(`/api/emails/${id}/ai-fact-card`, { method: 'PATCH', body: JSON.stringify({ status, review_note }) }),
  linkEmail: (id: string, payload: { customer_id: string; contact_name?: string }) => request<MailEmail>(`/api/emails/${id}/link`, { method: 'POST', body: JSON.stringify(payload) }).then(asMailEmail),
  createCustomerFromEmail: (id: string, payload: Omit<Customer, 'id' | 'created_at' | 'last_contact_date'>) => request<{ customer: Customer; email: MailEmail }>(`/api/emails/${id}/customers`, { method: 'POST', body: JSON.stringify(payload) }).then(result => ({ customer: asCustomer(result.customer), email: asMailEmail(result.email) })),
  updateEmailStatus: (id: string, status: MailEmail['status']) => request<MailEmail>(`/api/emails/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }).then(asMailEmail),
  tasks: (filters: { task_date?: string; from_date?: string; to_date?: string } = {}) => {
    const params = new URLSearchParams(filters as Record<string, string>)
    return request<Task[]>(`/api/tasks${params.size ? `?${params}` : ''}`,{cache:'no-store'}).then(rows => rows.map(asTask))
  },
  createTask: (payload: Omit<Task, 'id' | 'created_at' | 'completed_at'>) => request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(payload) }).then(asTask),
  removeTask: (id:string) => request('/api/tasks/'+id,{method:'DELETE'}),
  updateTaskStatus: (id: string, status: Task['status']) => request<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }).then(asTask),
  productKeywords: (productId?: string) => request<ProductKeyword[]>(`/api/keywords${productId ? `?product_id=${encodeURIComponent(productId)}` : ''}`),
  createProductKeyword: (payload: Omit<ProductKeyword, 'id' | 'created_at' | 'updated_at'>) => request<ProductKeyword>('/api/keywords', { method: 'POST', body: JSON.stringify(payload) }),
  updateProductKeyword: (id: string, payload: Omit<ProductKeyword, 'id' | 'created_at' | 'updated_at'>) => request<ProductKeyword>(`/api/keywords/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  crawlSources: () => request<CrawlSource[]>('/api/sources'),
  createCrawlSource: (payload: Omit<CrawlSource, 'id' | 'created_at' | 'updated_at' | 'last_run_at' | 'success_count' | 'failure_count'>) => request<CrawlSource>('/api/sources', { method: 'POST', body: JSON.stringify(payload) }),
  updateCrawlSource: (id: string, payload: Omit<CrawlSource, 'id' | 'created_at' | 'updated_at' | 'last_run_at' | 'success_count' | 'failure_count'>) => request<CrawlSource>(`/api/sources/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  domainBlocklist: () => request<DomainBlock[]>('/api/domain-blocklist'),
  createDomainBlock: (payload: Omit<DomainBlock, 'id' | 'created_at'>) => request<DomainBlock>('/api/domain-blocklist', { method: 'POST', body: JSON.stringify(payload) }),
  developmentCampaigns: () => request<DevelopmentCampaign[]>('/api/development-campaigns'),
  bootstrapNlFcPuBrazil: () => request<{ campaign: DevelopmentCampaign; queries: DiscoveryQuery[]; message: string }>('/api/development-campaigns/nl-fc-pu-brazil', { method: 'POST' }),
  developmentWorkspace: (id: string) => request<DevelopmentWorkspace>(`/api/development-campaigns/${id}/workspace`),
  importDevelopmentCsv: (id: string, file: File) => { const form = new FormData(); form.append('file', file); return upload<{ inserted: number; updated: number; skipped: number; message: string }>(`/api/development-campaigns/${id}/import-csv`, form) },
  importDevelopmentPdf: (id: string, file: File, sourceUrl: string) => { const form = new FormData(); form.append('file', file); form.append('source_url', sourceUrl); return upload<{ inserted: number; skipped: number; message: string }>(`/api/development-campaigns/${id}/import-pdf`, form) },
  verifyDevelopmentLead: (id: string) => request<{ lead: CustomerLead; evidence_count: number; message: string }>(`/api/customer-leads/${id}/verify-official`, { method: 'POST' }),
  updateDevelopmentLeadStatus: (id: string, payload: { development_status: '发现' | '待核实' | '合格' | '不匹配' | '已联系' | '已回复' | '拒绝联系'; note?: string }) => request<CustomerLead>(`/api/customer-leads/${id}/development-status`, { method: 'PATCH', body: JSON.stringify(payload) }),
  createOutreachDraft: (id: string) => request<{ draft: OutreachDraft; message: string }>(`/api/customer-leads/${id}/outreach-drafts`, { method: 'POST' }),
  approveOutreachDraft: (id: string, payload: { approval_state: '已审核' | '已拒绝'; approval_note?: string }) => request<OutreachDraft>(`/api/outreach-drafts/${id}/approval`, { method: 'PATCH', body: JSON.stringify(payload) }),
  tdsDocuments: () => request<TdsDocument[]>('/api/tds-documents'),
  tdsPresets: () => request<TdsPreset[]>('/api/tds-presets'),
  bootstrapTdsPreset: (presetId: TdsPreset['id']) => request<{ document: TdsDocument; applications: TdsApplication[]; reused: boolean; message: string }>(`/api/tds-presets/${presetId}/bootstrap`, { method: 'POST' }),
  parseTdsDocument: (file: File, payload: { product_id?: string; document_version?: string } = {}) => { const form = new FormData(); form.append('file', file); if (payload.product_id) form.append('product_id', payload.product_id); if (payload.document_version) form.append('document_version', payload.document_version); return upload<{ document: TdsDocument; applications: TdsApplication[]; reused: boolean; message: string }>('/api/tds-documents/parse', form) },
  tdsApplications: (documentId: string) => request<TdsApplication[]>(`/api/tds-documents/${documentId}/applications`),
  createTdsApplication: (documentId: string, payload: Omit<TdsApplication, 'id' | 'tds_document_id' | 'updated_at' | 'created_at'>) => request<TdsApplication>(`/api/tds-documents/${documentId}/applications`, { method: 'POST', body: JSON.stringify(payload) }),
  updateTdsApplication: (id: string, payload: Omit<TdsApplication, 'id' | 'tds_document_id' | 'updated_at' | 'created_at'>) => request<TdsApplication>(`/api/tds-applications/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  applicationDiscoveryTasks: () => request<ApplicationDiscoveryTask[]>('/api/application-discovery-tasks'),
  createApplicationDiscoveryTask: (payload: { tds_document_id: string; application_ids: string[]; target_region?: string; task_name?: string; candidate_limit: number; search_budget: number }) => request<{ task: ApplicationDiscoveryTask; queries: ApplicationDiscoveryQuery[]; message: string }>('/api/application-discovery-tasks', { method: 'POST', body: JSON.stringify(payload) }),
  deleteApplicationDiscoveryTask: (taskId: string) => request<{ deleted: boolean; task_id: string; message: string }>(`/api/application-discovery-tasks/${taskId}`, { method: 'DELETE' }),
  runApplicationDiscoveryTask: (taskId: string) => request<{ status: string; message: string }>(`/api/application-discovery-tasks/${taskId}/run`, { method: 'POST' }),
  applicationDiscoveryWorkspace: (taskId: string) => request<ApplicationDiscoveryWorkspace>(`/api/application-discovery-tasks/${taskId}/workspace`),
  manualPlusPacket: (taskId: string) => request<ManualPlusPacket>(`/api/application-discovery-tasks/${taskId}/chatgpt-packet`),
  importManualPlusResult: (taskId: string, rawText: string) => request<ManualPlusImportResult>(`/api/application-discovery-tasks/${taskId}/chatgpt-import`, { method: 'POST', body: JSON.stringify({ raw_text: rawText }) }),
  leadSearchTasks: () => request<LeadSearchTask[]>('/api/lead-search-tasks'),
  systemHealth: () => request<{ status: string; service: string; search_configured: boolean; ai_configured: boolean }>('/api/system/health'),
  createLeadSearchTask: (payload: Omit<LeadSearchTask, 'id' | 'user_id' | 'last_run_at' | 'last_run_status' | 'last_error' | 'created_at'>) => request<LeadSearchTask>('/api/lead-search-tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateLeadSearchTask: (id: string, payload: Omit<LeadSearchTask, 'id' | 'user_id' | 'last_run_at' | 'last_run_status' | 'last_error' | 'created_at'>) => request<LeadSearchTask>(`/api/lead-search-tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteLeadSearchTask: (id: string) => request<{ deleted: boolean; task_id: string; message: string }>(`/api/lead-search-tasks/${id}`, { method: 'DELETE' }),
  runLeadSearchTask: (id: string) => request<{ run_id?: string; status: string; message: string }>(`/api/lead-search-tasks/${id}/run`, { method: 'POST' }),
  pauseLeadSearchTask: (id: string) => request<{ message: string }>(`/api/lead-search-tasks/${id}/pause`, { method: 'POST' }),
  resumeLeadSearchTask: (id: string) => request<{ message: string }>(`/api/lead-search-tasks/${id}/resume`, { method: 'POST' }),
  cancelLeadSearchTask: (id: string) => request<{ message: string }>(`/api/lead-search-tasks/${id}/cancel`, { method: 'POST' }),
  runEnabledLeadSearchTasks: () => request<{ status: string; message: string }>('/api/lead-search-tasks/run-enabled', { method: 'POST' }),
  customerLeads: () => request<CustomerLead[]>('/api/customer-leads'),
  importCpph2aStrictLeads: (file: File) => { const form = new FormData(); form.append('file', file); return upload<StrictLeadImportResult>('/api/customer-leads/import-cpph-2a-strict', form) },
  exportStrictCustomerLeads: () => download('/api/customer-leads/strict-export', '严格客户名单.xlsx'),
  exportCustomerLeadsCsv: (filters = '') => download(`/api/customer-leads/export.csv${filters ? `?${filters}` : ''}`, '客户线索.csv'),
  importSeedLeads: (taskId: string, file: File) => { const form = new FormData(); form.append('task_id', taskId); form.append('file', file); return upload<{ inserted: number; updated: number; skipped: number; message: string }>('/api/customer-leads/import-seeds', form) },
  batchReviewCustomerLeads: (lead_ids: string[], status: CustomerLead['status'], exclusion_reason?: string) => request<{ updated: number }>('/api/customer-leads/batch-review', { method: 'POST', body: JSON.stringify({ lead_ids, status, exclusion_reason }) }),
  batchAddCustomerLeadsToCrm: (lead_ids: string[], priority: Customer['priority'] = 'MEDIUM', next_action?: string) => request<{ converted: number; failed: number; outcomes: { lead_id: string; ok: boolean; error?: string }[] }>('/api/customer-leads/batch-add-to-crm', { method: 'POST', body: JSON.stringify({ lead_ids, priority, next_action }) }),
  leadDiscoveryRuns: () => request<LeadDiscoveryRun[]>('/api/lead-discovery-runs'),
  reviewCustomerLead: (id: string, payload: { status: CustomerLead['status']; exclusion_reason?: string; notes?: string; watchlisted?: boolean }) => request<CustomerLead>(`/api/customer-leads/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  createDevelopmentTaskFromLead: (id: string, payload: { priority: Task['priority']; task_date: string; suggested_next_action?: string }) => request<Task>(`/api/customer-leads/${id}/development-task`, { method: 'POST', body: JSON.stringify(payload) }).then(asTask),
  convertCustomerLead: (id: string, payload: { email?: string; contact_person?: string; country?: string; product_interest?: string; application?: string; priority?: Customer['priority']; next_action?: string; next_followup_date?: string; notes?: string; customer_id?: string }) => request<{ customer: Customer; action: 'created' | 'updated' }>(`/api/customer-leads/${id}/convert`, { method: 'POST', body: JSON.stringify(payload) }).then(result => ({ ...result, customer: asCustomer(result.customer) })),
  dailyLog: (day: string) => request<DailyLog | null>(`/api/daily-logs?log_date=${encodeURIComponent(day)}`),
  saveDailyLog: (day: string, payload: Omit<DailyLog, 'id' | 'log_date' | 'created_at' | 'updated_at'>) => request<DailyLog>(`/api/daily-logs/${day}`, { method: 'PUT', body: JSON.stringify(payload) }),
  timeline: (filters: { event_date?: string; from_date?: string; to_date?: string } = {}) => {
    const params = new URLSearchParams(filters as Record<string, string>)
    return request<TimelineEvent[]>(`/api/timeline${params.size ? `?${params}` : ''}`)
  },
  imports: () => request<ImportBatch[]>('/api/imports'),
  previewImport: (payload: Record<string, unknown>) => request<ImportPreviewResult>('/api/imports/preview', { method: 'POST', body: JSON.stringify({ payload }) }),
  applyImport: (id: string, payload: { confirm_company_match: boolean; selected_customer_id?: string }) => request<ImportApplyResult | Record<string, unknown>>(`/api/imports/${id}/apply`, { method: 'POST', body: JSON.stringify(payload) }).then(result => 'customer' in result && result.customer ? ({ ...result, customer: asCustomer(result.customer as Customer), project: result.project ? asProject(result.project as Project) : null, products: Array.isArray(result.products) ? (result.products as Product[]).map(asProduct) : [], followup: result.followup ? asFollowup(result.followup as Followup) : null, task: result.task ? asTask(result.task as Task) : null }) : result),
  revertImport: (id: string) => request<{ batch_id: string; reverted_effects: number; message: string }>(`/api/imports/${id}/revert`, { method: 'POST' }),
}

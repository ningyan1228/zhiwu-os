import { DailyMailView } from './DailyMailView'
import { CustomerMailHistory } from './CustomerMailHistory'
import { CustomerContact } from './CustomerCards'
import { InquiryCustomerContext } from './InquiryCustomerLink'
import { primaryContactMailbox, primaryMailboxPrefix, workMailboxes } from './customerOwnership'
import { CustomerOwnership } from './OwnershipPanel'
import { colleagueLabel } from './mailIdentity'
import {TaskEditor,TaskList,externalName} from './DailyTasks'
import { ArchivePanel, LazyArchive } from './FullArchive'
import { customerIdentity, internalCustomerTag, primaryProductTag, savedPrimaryProduct } from './customerIdentity'

import OverviewBoards from './OverviewBoards'
import { ArchivedCustomers } from './ArchivedCustomers'
import { ImportHelp } from './ImportHelp'
import { FollowupBoard } from './FollowupBoard'
import { ReminderCalendar } from './ReminderCalendar'
import { OperationalRecordEditor, salesOrderFields, supplierDocumentFields } from './OperationalRecordEditor'
import { customerPlan, effectiveFollowupDate, reminderRows, type ReminderSnapshot } from './followupModel'
import { TradeDashboard } from './TradeDashboard'
import { OnlineRecords } from './OnlineEditing'
import { ArchivedFollowups, ArchivedProducts, ProductArchiveButton, RecordArchiveButton, resolveProductId } from './RecordArchives'
import type { ArchivedProduct } from './types'
import './WorkspacePolish.css'
import { KnowledgeBoundary } from './KnowledgeBoundary'
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight, Bell, CalendarDays, Check, ChevronLeft, ChevronRight, Circle, CircleCheck, CircleHelp, ClipboardList, Clock3, Flame, Grid2X2, LogOut,
  BookOpen, Brain, Factory, Globe2, Handshake, Home, Inbox, Layers3, Mail, Menu, Moon, MoreHorizontal, Network, Package, Paperclip, Plus, Radar, RefreshCw, Search, Settings, ShieldCheck, Sparkles, Star, Sun, Upload, Users, X, type LucideIcon
} from 'lucide-react'
import { customers as seedCustomers, followups as seedFollowups, products as seedProducts, projects as seedProjects, quotes as seedQuotes } from './data'
import { api } from './api'
import type { Customer, CustomerStage, DailyLog, EmailSync, Followup, ImportBatch, ImportPreview, MailAiFactCard, MailboxAccount, MailEmail, Product, ProductCustomerRelation, ProductProfileStatus, Project, Quote, SalesOrder, Supplier, SupplierContact, SupplierDocument, SupplierFollowup, SupplierInsight, SupplierProduct, SupplierProjectLink, SupplierRfq, Task, TimelineEvent, TradeCommitment, WorkspaceMember } from './types'
import './styles.css'
import './account-menu.css'
import { MemoryCRM, MemorySummary, chineseStage } from './CustomerMemory'
import { BusinessMap } from './BusinessMap'
import { TradeCommitmentLedger } from './TradeCommitmentLedger'
import { MailFactCard } from './MailFactCard'
import { MailWorkbench } from './MailWorkbench'
import './UnifiedTheme.css'
import './UnifiedShell.css'
import './WorkspacePolish.css'

const CustomerFootprints = lazy(()=>import('./CustomerFootprints').then(m=>({default:m.CustomerFootprints})))
const KnowledgeWorkspace = lazy(() => import('./KnowledgeWorkspace'))
const knowledgeRoutes = ['market-intelligence','inquiries','products','practice','assistant','studio','intelligence','settings']
const isKnowledgeRoute = () => knowledgeRoutes.includes(window.location.hash.slice(1).split('/')[0])
const crmRouteId = () => window.location.hash.match(/^#work\/crm\/([0-9a-f-]{36})$/i)?.[1]
const workRoute = () => window.location.hash.startsWith('#work/') ? window.location.hash.slice(6).split('/')[0] : ''

const customerViews = [['tasks','待办'],['crm','客户库'],['business-map','地图'],['mail','邮件']] as const
const customerView = (view: string) => customerViews.some(([key])=>key===view)
const oldLedgerRoute = () => /^#(?:work\/ledger|market-intelligence\/follow-up)(?:[/?]|$)/.test(location.hash)
type View = 'knowledge' | 'dashboard' | 'crm' | 'business-map' | 'commitments' | 'suppliers' | 'mail' | 'products' | 'relationships' | 'quotes' | 'projects' | 'tasks' | 'calendar' | 'imports'
type CrmFilter = 'all' | 'incomplete' | 'overdue'
const nav: [string, string, LucideIcon][] = [
  ['dashboard', '总览', Grid2X2], ['crm', '外贸 CRM', Users], ['business-map', '生意地图', Network], ['commitments', '承诺台账', Handshake], ['suppliers', '供应商中心', Factory], ['mail', '邮件中心', Mail], ['products', '产品中心', Package],
  ['relationships', '产品关系', Network], ['quotes', '报价管理', ClipboardList], ['assets', 'AI 资产', Sparkles], ['imports', 'AI 导入暂存箱', Inbox], ['tasks', '任务计划', ClipboardList], ['calendar', '工作日历', CalendarDays], ['projects', '项目推进', Layers3],
]
const stageLabels: Record<CustomerStage, string> = {
  New: '新线索', Inquiry: '询盘', Quoted: '已报价', Sample: '寄样中', Negotiation: '谈判中', Won: '已成交', Lost: '已流失',
  'New Inquiry': '新询盘', 'Technical Discussion': '技术沟通', Quotation: '报价沟通',
  'Sample Payment': '样品付款沟通', 'Sample Payment Pending': '等待样品付款',
  'Technical Testing': '技术测试', 'Technical Confirmation': '技术确认', 'Maintain Relationship': '关系维护',
}

function currentAccount() {
  let email = sessionStorage.getItem('zhiwu-account-email') || ''
  if (!email) {
    try {
      const token = sessionStorage.getItem('zhiwu-access-token') || ''
      const payload = token.split('.')[1]
      email = payload ? JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))?.email || '' : ''
    } catch { email = '' }
  }
  email = email.toLowerCase()
  const isPeter = email === 'peter@neonliontech.com'
  return {
    email,
    initial: isPeter ? 'P' : 'Z',
    name: isPeter ? 'Peter' : 'Zhiwu',
    role: isPeter ? 'Member' : 'Founder',
  }
}

function App() {
  const [editingTask,setEditingTask]=useState<Task|null>(null)
  const reloadTasks=async()=>setTasks(await api.tasks())
  const [industryBrief,setIndustryBrief]=useState(()=>!window.location.hash)
  const [authenticated, setAuthenticated] = useState(() => Boolean(sessionStorage.getItem('zhiwu-access-token')))
  useEffect(()=>{const expired=()=>{sessionStorage.removeItem('zhiwu-access-token');setAuthenticated(false)};window.addEventListener('workspace-session-expired',expired);return()=>window.removeEventListener('workspace-session-expired',expired)},[])
  const [theme, setTheme] = useState<'dark' | 'light'>(() => localStorage.getItem('zhiwu-theme') === 'light' ? 'light' : 'dark')
  const [view, setViewState] = useState<View>(() => oldLedgerRoute() ? 'crm' : isKnowledgeRoute() ? 'knowledge' : window.location.hash.startsWith('#mail') ? 'mail' : nav.some(([key])=>key===workRoute()) ? workRoute() as View : 'dashboard')
  const setView=(next:View)=>{if(next!=='knowledge') window.location.hash='work/'+next;setViewState(next)}
  const [routeRevision,setRouteRevision]=useState(0)
  useEffect(() => {
    const sync = () => {
      setRouteRevision(version => version + 1)
      if (oldLedgerRoute()) {
        window.history.replaceState(window.history.state, '', '#work/crm')
        setViewState('crm')
      } else if (isKnowledgeRoute()) setViewState('knowledge')
      else if (window.location.hash.startsWith('#mail')) setViewState('mail')
      else if (nav.some(([key])=>key===workRoute())) setViewState(workRoute() as View)
      else setViewState('dashboard')
    }
    if (oldLedgerRoute()) sync()
    window.addEventListener('hashchange',sync)
    return () => window.removeEventListener('hashchange',sync)
  }, [])
  const openView=(next:View)=>{ window.location.hash='work/'+next; setView(next); setSidebar(false) }
  const openKnowledge=(route:string)=>{ window.location.hash=route; setView('knowledge'); setSidebar(false) }
  const [sidebar, setSidebar] = useState(false)
  const [sidebarCompact,setSidebarCompact]=useState(()=>localStorage.getItem('workspace-sidebar-compact')==='1')
  useEffect(()=>{localStorage.setItem('workspace-sidebar-compact',sidebarCompact?'1':'0')},[sidebarCompact])
  const [customers, setCustomers] = useState<typeof seedCustomers>([])
  const [products, setProducts] = useState<typeof seedProducts>([])
  const [members, setMembers] = useState<WorkspaceMember[]>([])
  const [followupRows, setFollowupRows] = useState<typeof seedFollowups>([])
  const [dashboardStatus,setDashboardStatus]=useState('loading')
  const [dashboardRefresh,setDashboardRefresh]=useState(0)
  const [reminderData,setReminderData]=useState<ReminderSnapshot|null>(null)
  const [reminderError,setReminderError]=useState('')
  const [crmLoaded,setCrmLoaded]=useState(false)
  const [crmLoading,setCrmLoading]=useState(false)
  const [crmError,setCrmError]=useState('')
  const loadReminders=async(reportFailure=false)=>{
    setReminderError('');setCrmError('');setCrmLoading(true)
    try {
      const data=await api.reminders()
      if(!data||!Array.isArray(data.customers)||!Array.isArray(data.followups)||!Array.isArray(data.emails))throw Error('客户提醒返回不完整。')
      setReminderData(data);setCustomers(data.customers);setFollowupRows(data.followups);setCrmLoaded(true)
    } catch(e) {
      const message=e instanceof Error?e.message:'读取失败'
      setReminderError(message)
      if(reportFailure){
        setCrmError(message)
        throw e
      }
      try {
        const [customerRows,followups]=await Promise.all([api.customers(),api.followups()])
        if(!Array.isArray(customerRows)||!Array.isArray(followups))throw Error('实时 CRM 返回不完整。')
        setCustomers(customerRows);setFollowupRows(followups);setCrmLoaded(true)
        setCrmError('提醒汇总暂不可用，已加载实时客户及跟进记录。')
      } catch(reason) {setCrmError(reason instanceof Error?reason.message:'实时客户读取失败，请重试。')}
    } finally {setCrmLoading(false)}
  }
  const sharedCustomerData = useMemo(() => reminderData
    ? {...reminderData, customers, followups:followupRows}
    : {customers, followups:followupRows, emails:[], mail_baseline:'', mailboxes:[], mail_sync:[]},
    [reminderData,customers,followupRows])
  const sharedReminderRows=useMemo(()=>reminderRows(sharedCustomerData),[sharedCustomerData])
  useEffect(()=>{if(authenticated)void loadReminders()},[authenticated,dashboardRefresh])
  const [tradeCommitments, setTradeCommitments] = useState<TradeCommitment[]>([])
  const [projects, setProjects] = useState<typeof seedProjects>([])
  const refreshTasksPage=async()=>{
    const requests=[
      {label:'客户跟进',load:()=>loadReminders(true)},
      {label:'待办事项',load:reloadTasks},
      {label:'客户项目',load:async()=>setProjects(await api.projects())},
    ]
    const results=await Promise.allSettled(requests.map(({load})=>load()))
    return requests.filter((_,index)=>results[index].status==='rejected').map(({label})=>label)
  }
  const [quotes, setQuotes] = useState<typeof seedQuotes>([])
  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [productCustomerRelations, setProductCustomerRelations] = useState<ProductCustomerRelation[]>([])
  const [archivedProducts, setArchivedProducts] = useState<ArchivedProduct[]>([])
  async function refreshProducts() {
    const [active, archived] = await Promise.all([api.products(), api.archivedProducts()])
    setProducts(active); setArchivedProducts(archived)
  }
  const [emails, setEmails] = useState<MailEmail[]>([])
  const [mailStatus, setMailStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [mailRefresh, setMailRefresh] = useState(0)
  const [mailActivityRevision,setMailActivityRevision] = useState(0)
  const [mailMode,setMailMode] = useState<'daily'|'all'>('daily')
  const [emailSync, setEmailSync] = useState<EmailSync>({ status: 'Not configured', total_synced: 0, last_sync_time: null })
  const [mailbox, setMailbox] = useState<MailboxAccount>({ label: '当前邮件中心', email_address: null, is_active: false, configured: false })
  useEffect(() => {
    if (!authenticated) return
    let active = true
    setMailStatus('loading')
    void Promise.all([api.emails(), api.emailSync(), api.mailbox()]).then(([rows, sync, account]) => {
      if (!active) return
      setEmails(rows); setEmailSync(sync); setMailbox(account); setMailStatus('ready')
    }).catch(() => { if (active) setMailStatus('error') })
    return () => { active = false }
  }, [authenticated, dashboardRefresh, mailRefresh])
  const [tasks, setTasks] = useState<Task[]>([])
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [supplierInsights, setSupplierInsights] = useState<SupplierInsight[]>([])
  const [supplierLinks, setSupplierLinks] = useState<SupplierProjectLink[]>([])
  const [supplierRfqs, setSupplierRfqs] = useState<SupplierRfq[]>([])
  const [dailyLog, setDailyLog] = useState<DailyLog | null>(null)
  const [focusDate, setFocusDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [selected, setSelected] = useState<Customer | null>(null)
  const openCustomer = (customer: Customer) => { setSelectedEmail(null); setSelectedProject(null); setDetailEdit(null); setSelected(customer); setIndustryBrief(false); window.scrollTo(0,0) }
  const currentCustomer = selected ? customers.find(row=>row.id===selected.id) || null : null
  const detailReminder = currentCustomer ? reminderRows({...sharedCustomerData,customers:[currentCustomer]},undefined,true)[0] : undefined
  const [selectedEmail, setSelectedEmail] = useState<MailEmail | null>(null)
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null)
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null)
  const [modal, setModal] = useState<'customer' | 'customer-edit' | 'product' | 'product-edit' | 'product-history' | 'followup' | 'quote' | 'quote-edit' | 'task' | 'review' | 'password' | null>(null)
  useEffect(() => { setSelected(null); if(view!=='mail')setSelectedEmail(null); setSelectedSupplier(null); setSelectedProject(null); setSelectedProduct(null); setSelectedQuote(null); setHistoryProduct(null); setDetailEdit(null); setModal(null) }, [view, routeRevision])
  useEffect(()=>{
    const id=crmRouteId()
    if(view==='crm'&&id) {
      const customer=customers.find(row=>row.id===id)
      if(customer) setSelected(customer)
    }
  },[view,routeRevision,customers])
  const [detailEdit,setDetailEdit]=useState<'complete'|'reschedule'|null>(null)
  const [supplierModal, setSupplierModal] = useState<'create' | 'edit' | 'link' | 'rfq' | null>(null)
  const [relationProduct, setRelationProduct] = useState<Product | null>(null)
  const [query, setQuery] = useState('')
  const [crmFilter, setCrmFilter] = useState<CrmFilter>('all')
  const [globalQuery, setGlobalQuery] = useState('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('zhiwu-theme', theme)
  }, [theme])
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const account = useMemo(() => currentAccount(), [authenticated])
  const workbench = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    const customerItem = (customer: Customer) => ({ id: customer.id, title: customer.company_name, date: customer.next_followup_date })
    const emailItem = (email: MailEmail) => ({ id: email.id, title: email.subject || colleagueLabel(email.sender) || email.sender_name || email.sender, date: email.received_at })
    return {
      overdue_followups: customers.filter(customer => customer.next_followup_date && customer.next_followup_date < today).map(customerItem),
      quotation: customers.filter(customer => ['Quotation', 'Quoted'].includes(customer.customer_stage)).map(customerItem),
      sample: customers.filter(customer => ['Sample', 'Sample Payment', 'Sample Payment Pending', 'Technical Testing'].includes(customer.customer_stage)).map(customerItem),
      waiting_reply: emails.filter(email => ['unread', 'linked', 'followup_created'].includes(email.status)).map(emailItem),
      new_leads: emails.filter(email => email.status === 'new_lead' && !email.customer_id).map(emailItem),
      tasks: tasks.filter(task => task.status !== 'Completed').map(task => ({ id: task.id, title: task.title, date: task.task_date, priority: task.priority })),
    }
  }, [customers, emails, tasks])
  const today = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(`${focusDate}T12:00:00`))
  const visibleCustomers = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    return customers.filter(customer => {
      const matchesQuery = `${customer.company_name} ${customer.country} ${customer.contact_person} ${customer.product_interest} ${customer.application || ''} ${customer.customer_summary || ''} ${customer.customer_need || ''} ${(customer.customer_tags || []).join(' ')}`.toLowerCase().includes(query.toLowerCase())
      if (!matchesQuery) return false
      if (crmFilter === 'incomplete') return isCustomerIncomplete(customer)
      if (crmFilter === 'overdue') return Boolean(customer.next_followup_date && customer.next_followup_date < today)
      return true
    })
  }, [customers, query, crmFilter])
  const crmActionCount = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    return customers.filter(customer => isCustomerIncomplete(customer) || Boolean(customer.next_followup_date && customer.next_followup_date < today)).length
  }, [customers])
  const alertDate = new Date().toISOString().slice(0, 10)
  const hasNotifications = !reminderError && (sharedReminderRows.some(r=>!r.dateReview&&r.days!==null&&r.days<=3) || !!reminderData?.emails.length)
  useEffect(() => {
    if (!authenticated || !sessionStorage.getItem('zhiwu-access-token')) return
    let active=true
    const loadWorkspace = async () => {
      setDashboardStatus('loading')
      // Only task/commitment data gates dashboard statistics. CRM and followups
      // already arrive together through loadReminders; do not fetch them twice.
      const results=await Promise.allSettled([api.tasks(),api.tradeCommitments()])
      if(!active)return
      if(results[0].status==='fulfilled')setTasks(results[0].value)
      if(results[1].status==='fulfilled')setTradeCommitments(results[1].value)
      setDashboardStatus(results.every(r=>r.status==='fulfilled')?'ready':'error')
      // Secondary modules load independently, without blocking today's work.
      const load=async<T,>(request:()=>Promise<T>,save:(data:T)=>void)=>{
        try{const data=await request();if(active)save(data)}catch(error){console.info('Secondary workspace data unavailable',error)}
      }
      await Promise.allSettled([
        load(api.products,setProducts),load(api.archivedProducts,setArchivedProducts),load(api.projects,setProjects),
        load(api.quotes,setQuotes),load(api.orders,setOrders),
        load(api.productCustomerRelations,setProductCustomerRelations),load(api.workspaceMembers,setMembers),
        load(api.timeline,setTimelineEvents),load(()=>api.dailyLog(focusDate),setDailyLog),
        load(api.suppliers,setSuppliers),load(api.supplierProjectLinks,setSupplierLinks),
        load(api.supplierRfqs,setSupplierRfqs),load(api.supplierInsights,setSupplierInsights)
      ])
    }
    void loadWorkspace().catch(error => {if(active)setDashboardStatus('error');console.error('Unable to load workspace data:', error)})
    return()=>{active=false}
  }, [authenticated, focusDate, dashboardRefresh])
  useEffect(() => {
    const match = window.location.hash.match(/^#mail\/([^/]+)$/)
    if (!match || match[1] === 'unlinked') return
    const email = emails.find(item => item.id === match[1])
    if (email) { setView('mail'); setSelectedEmail(email) }
  }, [emails])
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(error => console.info('PWA service worker unavailable', error))
    }
  }, [])
  const addCustomer = async (form: HTMLFormElement) => {
    const value = Object.fromEntries(new FormData(form)) as Record<string, string>
    const customer = await api.createCustomer({ company_name: value.company_name, country: value.country, contact_person: value.contact_person, email: value.email, whatsapp: value.whatsapp || '', product_interest: value.product_interest || '', customer_stage: value.customer_stage as CustomerStage, next_followup_date: value.next_followup_date || '', notes: value.notes || '', industry:value.industry,website:value.website,wechat:value.wechat,priority:value.priority as Customer['priority'],customer_value:Number(value.customer_value)||3,application:value.application,status_label:value.status_label,customer_summary:value.customer_summary,customer_background:value.customer_background,customer_need:value.customer_need,important_notes:value.important_notes,customer_tags: primaryProductTag((value.customer_tags||'').split(/[,，\n]/).map(v=>v.trim()).filter(Boolean), value.product_id).concat(workMailboxes.filter(email=>email===value.contact_mailbox).map(email=>primaryMailboxPrefix+email)) })
    setCustomers(current => [customer, ...current])
    setModal(null)
  }
  const addProduct = async (form: HTMLFormElement) => {
    const value = Object.fromEntries(new FormData(form)) as Record<string, string>
    const list = (key: string) => (value[key] || '').split(/[,，\n]/).map(item => item.trim()).filter(Boolean)
    const payload = { product_name: value.product_name, product_code: value.product_code, category: value.category || '', application: value.application || '', description: value.description || '', notes: value.notes || '', technical_keywords: list('technical_keywords'), confirmed_applications: list('confirmed_applications'), target_industries: list('target_industries'), target_company_types: list('target_company_types'), exclusion_rules: list('exclusion_rules'), evidence_urls: list('evidence_urls'), profile_status: (value.profile_status || '草稿') as Product['profile_status'] }
    const product = await api.createProduct(payload)
    setProducts(current => [product, ...current])
    setModal(null)
  }
  const updateProductProfile = async (form: HTMLFormElement) => {
    if (!selectedProduct) return
    const value = Object.fromEntries(new FormData(form)) as Record<string, string>
    const list = (key: string) => (value[key] || '').split(/[,，\n]/).map(item => item.trim()).filter(Boolean)
    const payload = { product_name: value.product_name, product_code: value.product_code, category: value.category || '', application: value.application || '', description: value.description || '', notes: value.notes || '', technical_keywords: list('technical_keywords'), confirmed_applications: list('confirmed_applications'), target_industries: list('target_industries'), target_company_types: list('target_company_types'), exclusion_rules: list('exclusion_rules'), evidence_urls: list('evidence_urls'), profile_status: (value.profile_status || '草稿') as Product['profile_status'] }
    const product = await api.updateProduct(selectedProduct.id, payload)
    setProducts(current => current.map(item => item.id === product.id ? product : item))
    setSelectedProduct(product); setModal(null)
  }
  const addFollowup = async (form: HTMLFormElement) => {
    if (!selected) return
    const value = Object.fromEntries(new FormData(form)) as Record<string, string>
    const payload: Omit<Followup, 'id'> = { customer_id: selected.id, date: value.date, content: value.content, next_action: value.next_action.trim(), status: 'Open' }
    const record = sessionStorage.getItem('zhiwu-access-token') ? await api.createFollowup(payload) : { ...payload, id: `demo-followup-${Date.now()}` }
    setFollowupRows(current => [record, ...current.filter(row=>row.id!==record.id)]); setModal(null); void loadReminders()
  }
  const addQuote = async (payload: Omit<Quote, 'id'>) => {
    const quote = sessionStorage.getItem('zhiwu-access-token') ? await api.createQuote(payload) : { ...payload, id: `demo-quote-${Date.now()}`, quote_number: `DEMO-${Date.now()}`, version: 1, created_at: new Date().toISOString().slice(0, 10) }
    setQuotes(current => [quote, ...current]); setModal(null)
  }
  const editQuote = async (quote: Quote, payload: Partial<Omit<Quote, 'id' | 'customer_id' | 'quote_number' | 'version' | 'created_at' | 'updated_at'>>) => {
    const updated = await api.updateQuote(quote.id, payload)
    setQuotes(current => current.map(item => item.id === updated.id ? updated : item)); setSelectedQuote(updated); setModal(null)
  }
  const createQuoteRevision = async (quote: Quote) => {
    const revision = await api.createQuoteRevision(quote.id)
    setQuotes(current => [revision, ...current]); setSelectedQuote(revision); setModal('quote-edit')
  }
  const importMailQuoteDrafts = async () => {
    const result = await api.quoteMailDrafts()
    setQuotes(current => [...result.quotes, ...current]); alert(result.message + `\n本次新增 ${result.created} 条草稿，跳过 ${result.skipped} 封。`)
  }
  const convertQuoteToOrder = async (quote: Quote) => {
    if (!window.confirm(`确认将 ${quote.quote_number || '该报价'} V${quote.version || 1} 转为销售订单？仅已接受且具真实发送凭证的报价可转换。`)) return
    const order = await api.convertQuoteToOrder(quote.id)
    setOrders(current => [order, ...current]); setQuotes(current => current.map(item => item.id === quote.id ? { ...item, converted_order_id: order.id } : item))
  }
  const updateStage = async (customer: Customer, stage: CustomerStage) => {
    const updated = { ...customer, customer_stage: stage }
    const payload = {company_name:customer.company_name,country:customer.country,contact_person:customer.contact_person,customer_stage:stage}
    const next = sessionStorage.getItem('zhiwu-access-token') ? await api.updateCustomer(customer.id, payload) : updated
    setCustomers(current => current.map(item => item.id === customer.id ? next : item)); setSelected(next)
  }
  const editCustomer = async (form: HTMLFormElement) => {
    if (!selected) return
    const value = Object.fromEntries(new FormData(form)) as Record<string, string>
    const selectedProduct = products.find(product => product.id === value.product_id)
    const tags = primaryProductTag([...value.customer_tags.split(/[,，\n]/).map(item => item.trim()).filter(t=>t&&!internalCustomerTag(t)), ...(selected.customer_tags||[]).filter(tag=>internalCustomerTag(tag)&&!tag.startsWith(primaryMailboxPrefix)), ...workMailboxes.filter(email=>email===value.contact_mailbox).map(email=>primaryMailboxPrefix+email)], value.product_id)
    const edited: Customer = {
      ...selected,
      company_name: value.company_name.trim(), country: value.country.trim(), contact_person: value.contact_person.trim(), email: value.email.trim(),
      whatsapp: value.whatsapp.trim(), website: value.website.trim(), wechat: value.wechat.trim(), industry: value.industry.trim(),
      priority: value.priority as Customer['priority'], customer_value: Math.min(5, Math.max(1, Number(value.customer_value) || 3)),
      customer_stage: value.customer_stage as CustomerStage, product_interest: value.product_interest.trim() || selectedProduct?.product_code || '',
      application: value.application.trim(), status_label: value.status_label.trim(),
      customer_summary: value.customer_summary.trim(), customer_background: value.customer_background.trim(), customer_need: value.customer_need.trim(),
      important_notes: value.important_notes.trim(), notes: value.notes.trim(), customer_tags: tags,
    }
    const { id: _id, created_at: _createdAt, last_contact_date: _lastContactDate, next_followup_date: _date, next_action: _action, ...payload } = edited
    const updated = await api.updateCustomer(selected.id, payload)
    const projectId = value.project_id
    if (projectId) {
      const project = projects.find(item => item.id === projectId)
      if (project) {
        const projectUpdated = await api.updateProject(projectId, {
          project_name: value.project_name.trim() || project.project_name, product_id: value.product_id || undefined,
          application: value.application.trim(), stage: value.customer_stage as CustomerStage, notes: value.project_notes.trim(),
        })
        setProjects(current => current.map(item => item.id === projectUpdated.id ? projectUpdated : item))
      }
    }
    setCustomers(current => current.map(item => item.id === updated.id ? updated : item)); setSelected(updated); setModal(null)
  }
  const updateCrmFromEmail = async (email: MailEmail, payload: { customer_id: string; project_id?: string; product_id?: string; customer_stage: CustomerStage; next_action: string; followup_date: string; notes: string; create_task: boolean; task_date?: string }) => {
    const result = await api.updateCrmFromEmail(email.id, payload)
    setCustomers(current => current.map(item => item.id === result.customer.id ? result.customer : item))
    if (result.project) setProjects(current => current.map(item => item.id === result.project!.id ? result.project! : item))
    setFollowupRows(current => [result.followup, ...current])
    if (result.task) setTasks(current => [result.task!, ...current])
    setEmails(current => current.map(item => item.id === email.id ? result.email : item))
    setSelectedEmail(current => current?.id === email.id ? result.email : current)
    setMailActivityRevision(value=>value+1)
  }
  const linkEmail = async (email: MailEmail, customer: Customer) => {
    const linked = await api.linkEmail(email.id, { customer_id: customer.id, contact_name: customer.contact_person })
    setEmails(current => current.map(item => item.id === email.id ? linked : item))
    setSelectedEmail(current => current?.id === email.id ? linked : current)
    setMailActivityRevision(value=>value+1)
  }
  const createCustomerFromEmail = async (email: MailEmail, payload: Omit<Customer, 'id' | 'created_at' | 'last_contact_date'>) => {
    const result = await api.createCustomerFromEmail(email.id, payload)
    setCustomers(current => [result.customer, ...current])
    setEmails(current => current.map(item => item.id === email.id ? result.email : item))
    setSelectedEmail(current => current?.id === email.id ? result.email : current)
    setMailActivityRevision(value=>value+1)
  }
  const updateEmailStatus = async (email: MailEmail, status: MailEmail['status']) => {
    const updated = await api.updateEmailStatus(email.id, status)
    setEmails(current => current.map(item => item.id === email.id ? updated : item))
    setSelectedEmail(current => current?.id === email.id ? updated : current)
  }
  const linkProductCustomer = async (customer: Customer) => {
    if (!relationProduct) return
    const relation = await api.linkProductCustomer(relationProduct.id, customer.id)
    setProductCustomerRelations(current => current.some(item => item.id === relation.id) ? current : [relation, ...current])
    setRelationProduct(null)
  }
  const addTask = async (form: HTMLFormElement) => {
    const value = Object.fromEntries(new FormData(form)) as Record<string, string>
    const task = await api.createTask({
      title: value.title, description: [value.customer_id==='external'?'未建卡客户：'+value.external_name.trim():'',value.description].filter(Boolean).join('\n'), category: value.category as Task['category'], priority: value.priority as Task['priority'], status: 'Pending',
      task_date: value.task_date, start_time: value.start_time || null, end_time: value.end_time || null,
      estimated_minutes: value.estimated_minutes ? Number(value.estimated_minutes) : null,
      customer_id: value.customer_id==='external'?null:value.customer_id || null, project_id: value.project_id || null, product_id: value.product_id || null,
    })
    setTasks(current => [...current, task].sort((a, b) => `${a.task_date}${a.start_time || ''}`.localeCompare(`${b.task_date}${b.start_time || ''}`)))
    setModal(null)
  }
  const toggleTask = async (task: Task) => {
    const updated = await api.updateTaskStatus(task.id, task.status === 'Completed' ? 'Pending' : 'Completed')
    setTasks(current => current.map(item => item.id === task.id ? updated : item))
    if (updated.status === 'Completed') {
      const events = await api.timeline({ event_date: focusDate })
      setTimelineEvents(current => [...events, ...current.filter(item => item.event_date !== focusDate)])
    }
  }
  const saveDailyReview = async (form: HTMLFormElement) => {
    const value = Object.fromEntries(new FormData(form)) as Record<string, string>
    const record = await api.saveDailyLog(focusDate, { summary: value.summary || '', problem: value.problem || '', tomorrow_plan: value.tomorrow_plan || '', rating: value.rating ? Number(value.rating) : null })
    setDailyLog(record); setModal(null)
    setTimelineEvents(await api.timeline())
  }
  const openEmail = (email: MailEmail) => {
    window.history.replaceState(null, '', `${window.location.pathname}#mail/${email.id}`)
    setSelected(null); setView('mail'); setSelectedEmail(email)
  }
  const openNotificationTask = (task: Task) => {
    setFocusDate(task.task_date)
    setView('tasks')
    setNotificationsOpen(false)
  }
  const openNotificationEmail = (email: MailEmail) => {
    setNotificationsOpen(false)
    openEmail(email)
  }
  const archiveSupplier = async (supplier: Supplier) => {
    const relatedLinks = supplierLinks.filter(item => item.supplier_id === supplier.id).length
    const relatedRfqs = supplierRfqs.filter(item => item.supplier_id === supplier.id).length
    const warning = [
      `确定从供应商中心删除“${supplier.company_name}”吗？`,
      relatedLinks ? `它关联了 ${relatedLinks} 个客户项目。` : '',
      relatedRfqs ? `它有 ${relatedRfqs} 条供应商询价。` : '',
      '删除后将不再显示在当前列表；关联项目、询价、资料和跟进记录会保留，方便追溯。',
    ].filter(Boolean).join('\n')
    if (!window.confirm(warning)) return
    try {
      const result = await api.deleteSupplier(supplier.id)
      setSuppliers(current => current.filter(item => item.id !== supplier.id))
      setSupplierInsights(current => current.filter(item => item.supplier_id !== supplier.id))
      setSelectedSupplier(current => current?.id === supplier.id ? null : current)
      setEditingSupplier(current => current?.id === supplier.id ? null : current)
      setSupplierModal(current => current === 'edit' ? null : current)
      alert(result.message)
    } catch (error) {
      alert(error instanceof Error ? error.message : '删除失败，请稍后重试。')
    }
  }
  const signOut = () => {
    localStorage.removeItem('sb-lyozybqqgwnohqjtzmpx-auth-token')
    window.dispatchEvent(new Event('workspace-signout'))
    sessionStorage.removeItem('zhiwu-access-token')
    sessionStorage.removeItem('zhiwu-account-email')
    window.history.replaceState(null, '', window.location.pathname)
    setAccountMenuOpen(false)
    setNotificationsOpen(false)
    setAuthenticated(false)
  }
  if (!authenticated) return <Login onAuthenticated={() => setAuthenticated(true)} />
  return <div className={`app-shell${sidebarCompact?' sidebar-compact':''}`}>
    {industryBrief && <div className="modal-layer industry-brief-layer">
      <section className="industry-brief-panel" role="dialog" aria-modal="true" aria-labelledby="industry-brief-title"
        onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented) setIndustryBrief(false) }}>
        <div className="industry-brief-head">
          <h2 id="industry-brief-title">行业情报</h2>
          <button type="button" className="industry-brief-close" aria-label="关闭行业情报" onClick={() => setIndustryBrief(false)}><X size={17}/></button>
        </div>
        <div className="industry-brief-body">
          <KnowledgeBoundary><Suspense fallback={<p role="status">正在读取行业情报…</p>}>
            <KnowledgeWorkspace theme={theme} brief/>
          </Suspense></KnowledgeBoundary>
        </div>
        <div className="industry-brief-footer">
          <button type="button" className="industry-brief-all" onClick={() => { setIndustryBrief(false); openKnowledge('intelligence') }}>
            查看全部情报 <ArrowUpRight size={15}/>
          </button>
        </div>
      </section>
    </div>}
    <aside className={`sidebar ${sidebar ? 'is-open' : ''}`} onClickCapture={e=>{if(sidebarCompact&&(e.target as HTMLElement).closest('summary'))setSidebarCompact(false)}}>
      <div className="brand"><div className="brand-mark"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="干就是学工作站"/></div><div><strong>干就是学</strong><span>工作站</span></div><button className="mobile-close" onClick={() => setSidebar(false)}><X size={18}/></button></div>
      <nav className="unified-nav">
        <button className={['dashboard','calendar'].includes(view)?'active':''} title="今日工作" onClick={()=>openView('dashboard')}><Grid2X2 size={18}/><span>今日工作</span></button>
        <details open={view === 'knowledge' && /^#market-intelligence(?:\/(?:gallery|results|map|leads)(?:\/.*)?)?$/.test(location.hash)}>
          <summary title="客户开发"><Radar size={18}/>客户开发</summary>
          {[['market-intelligence','客户库'],['market-intelligence/gallery','国家客户图鉴'],['market-intelligence/results','开发成果']].map(([route,label]) => {
            const active = view === 'knowledge' && (route !== 'market-intelligence' ? location.hash === '#' + route : /^#market-intelligence(?:\/(?:map|leads)(?:\/.*)?)?$/.test(location.hash))
            return <button key={route} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} onClick={() => openKnowledge(route)}>{label}</button>
          })}
        </details>
        <button className={view==='knowledge'&&location.hash.startsWith('#intelligence')?'active':''} title="行业情报" onClick={()=>openKnowledge('intelligence')}><Radar size={18}/><span>行业情报</span></button>
        <button className={view==='knowledge'&&location.hash==='#inquiries'?'active':''} title="询盘往来" onClick={()=>openKnowledge('inquiries')}><Mail size={18}/><span>询盘往来</span></button>
        <button className={customerView(view)||currentCustomer?'active':''} title="客户" onClick={()=>{setSelected(null);openView('tasks')}}><Users size={18}/><span>客户</span></button>
        <details><summary title="产品中心"><Package size={18}/>产品中心</summary><button onClick={()=>openView('products')}>产品画像库</button><button onClick={()=>openKnowledge('products')}>产品技术资料</button><button onClick={()=>openView('relationships')}>产品关系</button></details>
        <details><summary title="经营管理"><Layers3 size={18}/>经营管理</summary>{nav.filter(([key])=>['suppliers','commitments','quotes','projects'].includes(key)).map(([key,label,Icon])=><button key={key} className={view===key?'active':''} onClick={()=>openView(key as View)}><Icon size={16}/>{label}</button>)}</details>
        <details><summary title="更多工具"><Sparkles size={18}/>更多工具</summary>{[['market-intelligence/overview','开发总览'],['market-intelligence/products','产品匹配'],['market-intelligence/sources','来源与核验'],['practice','外贸学习'],['assistant','回复助手'],['studio','内容工作室'],['settings','资料账号与设置']].map(([route,label])=><button key={route} onClick={()=>openKnowledge(route)}>{label}</button>)}<button onClick={()=>openView('imports')}>AI 导入暂存箱</button></details>
      </nav>
      <div className="nav-bottom"><a href="https://notes.101921.xyz/" target="_blank" rel="noopener noreferrer" aria-label="在新标签页打开知识库"><CalendarDays size={18}/><span>知识库 ↗</span></a><button onClick={() => setModal('password')}><Settings size={18}/><span>设置</span></button><button className="profile" onClick={() => setModal('password')}><div className="avatar">{account.initial}</div><div><b>{account.name}</b><small>{account.role} · 修改密码</small></div><ChevronRight size={16}/></button></div>
    </aside>
    <main className={(view==='business-map'?'map-workspace ':'')+(customerView(view)||currentCustomer?'customer-workspace customer-view':'')}>
      <header><button className="sidebar-width-toggle" aria-label={sidebarCompact?'展开侧栏':'收起侧栏'} title={sidebarCompact?'展开侧栏':'收起侧栏'} aria-expanded={!sidebarCompact} onClick={()=>setSidebarCompact(v=>!v)}>{sidebarCompact?<ChevronRight size={18}/>:<ChevronLeft size={18}/>}</button><button className="menu" onClick={() => setSidebar(true)}><Menu/></button><div className="crumb">工作空间 <ChevronRight size={15}/> <b>{currentCustomer ? '客户档案' : { knowledge: location.hash.includes('follow-up') ? '团队台账' : ({intelligence:'行业情报',inquiries:'询盘往来',products:'产品技术资料',settings:'资料账号与设置','market-intelligence':'客户开发'}[location.hash.slice(1).split('/')[0]] || '更多工具'), dashboard: '今日工作', crm: '客户库', 'business-map': '生意地图', commitments: '承诺台账', suppliers: '供应商中心', mail: '邮件中心', products: '产品中心', relationships: '产品关系', quotes: '报价管理', imports: 'AI 导入暂存箱', tasks: '我的待办', calendar: '工作日历', projects: '项目推进' }[view]}</b></div><div className="header-actions">{view==='knowledge'&&<div id="knowledge-account-slot"/>}{view==='knowledge' ? <button className="theme-toggle" onClick={()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true}))}><Search size={17}/>搜索产品或客户</button> : <label className="global-search"><Search size={17}/><input value={globalQuery} onChange={event => setGlobalQuery(event.target.value)} placeholder="搜索客户、产品、项目或邮件" /></label>}<button className="theme-toggle" type="button" onClick={() => setTheme(current => current === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'} title={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}<span>{theme === 'dark' ? '浅色' : '深色'}</span></button><div className="notification-wrap"><button className="icon-button" aria-label="打开提醒中心" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(current => !current)}><Bell size={19}/>{hasNotifications && <i/>}</button>{notificationsOpen && <NotificationCenter tasks={sharedReminderRows.filter(r=>!r.dateReview&&r.days!==null&&r.days<=3).map(r=>({id:r.customer.id,title:r.customer.company_name,task_date:alertDate,category:r.status,priority:'normal',status:'Pending'} as Task))} emails={reminderData?.emails||[]} onOpenTask={()=>{setView('tasks');setNotificationsOpen(false)}} onOpenEmail={openNotificationEmail} onOpenTasks={() => { setFocusDate(new Date().toISOString().slice(0, 10)); setView('tasks'); setNotificationsOpen(false) }} onOpenMail={() => { setView('mail'); setNotificationsOpen(false) }} />}</div><div className="account-menu"><button className="avatar avatar-small account-trigger" aria-label="打开账号菜单" aria-expanded={accountMenuOpen} onClick={() => setAccountMenuOpen(current => !current)}>{account.initial}</button>{accountMenuOpen && <div className="account-popover"><b>{account.name}</b><small>{account.email || '当前登录账号'}</small><button onClick={signOut}><LogOut size={15}/>退出登录</button></div>}</div></div></header>
      {globalQuery.trim() && <WorkspaceSearch query={globalQuery} customers={customers} products={products} projects={projects} emails={emails} close={() => setGlobalQuery('')} openCustomer={customer => { setGlobalQuery(''); openCustomer(customer) }} openProduct={() => setView('products')} openProject={customer => { setView('projects'); setSelected(customer) }} openEmail={openEmail} />}

      {(customerView(view)||currentCustomer)&&<nav className="customer-workspace customer-tabs" aria-label="客户视图">{customerViews.map(([key,label])=><button key={key} aria-current={!currentCustomer&&view===key?'page':undefined} onClick={()=>{setSelected(null);openView(key)}}>{label}</button>)}</nav>}
      {currentCustomer ? null : <>
      {view === 'knowledge' && !industryBrief && <KnowledgeBoundary><Suspense fallback={<div className="knowledge-loading" role="status">正在打开阳光心材料…</div>}><InquiryCustomerContext.Provider value={{customers,openCustomer}}><KnowledgeWorkspace theme={theme}/></InquiryCustomerContext.Provider></Suspense></KnowledgeBoundary>}
      {['dashboard','calendar'].includes(view)&&<nav className="audit-tabs today-views" aria-label="今日工作视图">{([['dashboard','今日总览'],['tasks','我的待办'],['calendar','工作日历']] as const).map(([id,label])=><button key={id} aria-current={view===id?'page':undefined} aria-pressed={view===id} onClick={()=>openView(id)}>{label}</button>)}</nav>}
      {view === 'dashboard' && <OverviewBoards navigate={route=>route.startsWith('work/crm/') ? (window.location.hash=route) : route.startsWith('work/') ? openView(route.slice(5) as View) : openKnowledge(route)}/>}


      {view==='projects'&&<OnlineRecords resource="projects" customers={customers} changed={async()=>setProjects(await api.projects())}/>}
      {view==='suppliers'&&<div>{['supplier_contacts','supplier_products','supplier_followups','supplier_project_links','supplier_rfqs'].map(resource=><OnlineRecords key={resource} resource={resource} customers={customers} suppliers={suppliers} changed={async()=>{setSupplierLinks(await api.supplierProjectLinks());setSupplierRfqs(await api.supplierRfqs())}}/>)}</div>}
      {['quotes','calendar','commitments','products','relationships','projects','imports'].includes(view)&&<ArchivePanel view={view} customers={customers} openCustomer={openCustomer}/>}
      {view==='knowledge'&&location.hash.startsWith('#inquiries')&&<LazyArchive view="inquiries" customers={customers} openCustomer={openCustomer}/>}
      {view === 'crm' && (crmLoading || crmError || !crmLoaded) && <section className="full-archive" aria-label="实时 CRM 读取状态"><p role={crmError?'alert':'status'}>{crmLoading ? '正在读取实时客户与跟进记录…' : crmError || '客户尚未读取完成。'}{!crmLoaded ? ' 尚未取得客户数量。' : ' 已保留最近成功读取的客户记录。'}</p><button disabled={crmLoading} onClick={()=>void loadReminders()}>重新读取实时客户</button></section>}
      {view === 'crm' && crmLoaded && <MemoryCRM actions={<ArchivedCustomers/>} data={sharedCustomerData} projects={projects} emails={emails} refresh={()=>loadReminders(true)} historical={<LazyArchive view="ledger" customers={customers} openCustomer={openCustomer}/>} open={openCustomer} create={() => setModal('customer')} addFollowup={customer => { openCustomer(customer); setDetailEdit('complete') }} />}
      {view === 'business-map' && <Suspense fallback={<p className="page">正在打开客户地图…</p>}><CustomerFootprints customers={customers} followups={followupRows} openCustomer={openCustomer} refresh={loadReminders} tools={<><details><summary>业务明细与证据</summary><BusinessMap customers={customers} products={products} projects={projects} followups={followupRows} emails={emails} tasks={tasks} timelineEvents={timelineEvents} openCustomer={openCustomer} openEmail={openEmail} openProject={setSelectedProject}/></details></>}/></Suspense>}
      {view === 'commitments' && <TradeCommitmentLedger commitments={tradeCommitments} customers={customers} projects={projects} products={products} create={async payload => { const created = await api.createTradeCommitment(payload); setTradeCommitments(current => [created, ...current]) }} update={async (id, payload) => { const updated = await api.updateTradeCommitment(id, payload); setTradeCommitments(current => current.map(item => item.id === id ? updated : item)) }} />}
      {['crm','business-map','projects','mail','products'].includes(view)&&<details className="audit-provenance"><summary>统计口径与数据来源</summary><p>{({crm:'来源：工作站 CRM。单位：客户记录；按当前账号可见范围及页面搜索筛选。', 'business-map':'来源：工作站 CRM；按客户记录展示，与公开客户开发库分开。',projects:'来源：项目记录。单位：商机；同一客户可有多个商机，不能与客户数直接比较。',tasks:'来源：CRM、邮件及已保存任务。报价与样品按客户阶段统计；待处理邮件包含 unread、linked、followup_created；新线索为未关联客户的 new_lead 邮件。它们不是今天必须完成的任务数。',mail:'来源：邮件中心。单位：封；按页面状态筛选，不等于客户数或跟进任务数。',products:'来源：工作站产品画像。单位：画像记录；与技术资料页的产品类别数不同。'} as Record<string,string>)[view]}</p></details>}
      {view === 'suppliers' && <SupplierCenter suppliers={suppliers} links={supplierLinks} rfqs={supplierRfqs} insights={supplierInsights} open={setSelectedSupplier} edit={supplier => { setEditingSupplier(supplier); setSupplierModal('edit') }} remove={archiveSupplier} create={() => setSupplierModal('create')} link={() => setSupplierModal('link')} createRfq={() => setSupplierModal('rfq')} />}
      {view==='mail'&&<>
        <nav className="customer-workspace customer-tabs" aria-label="邮件查看方式">
          <button aria-pressed={mailMode==='daily'} aria-current={mailMode==='daily'?'page':undefined} onClick={()=>setMailMode('daily')}>按日往来</button>
          <button aria-pressed={mailMode==='all'} aria-current={mailMode==='all'?'page':undefined} onClick={()=>setMailMode('all')}>全部邮件</button>
        </nav>
        {mailMode==='daily'
          ? <DailyMailView customers={customers} reminders={sharedReminderRows} revision={mailRefresh+mailActivityRevision} openCustomer={openCustomer} openEmail={async id=>openEmail(await api.email(id))}/>
          : <MailCenter emails={emails} sync={emailSync} mailbox={mailbox} readStatus={mailStatus} refresh={() => {setMailRefresh(value => value + 1);void loadReminders()}} customers={customers} projects={projects} products={products} open={openEmail} />}
      </>}
      {view === 'imports' && <ImportInbox customers={customers} afterApplied={async () => { const [customerRows, productRows, loadedFollowups, loadedProjects, taskRows, events, supplierRows, links, rfqs, insights] = await Promise.all([api.customers(), api.products(), api.followups(), api.projects(), api.tasks(), api.timeline(), api.suppliers(), api.supplierProjectLinks(), api.supplierRfqs(), api.supplierInsights()]); setCustomers(customerRows); setProducts(productRows); setFollowupRows(loadedFollowups); setProjects(loadedProjects); setTasks(taskRows); setTimelineEvents(events); setSuppliers(supplierRows); setSupplierLinks(links); setSupplierRfqs(rfqs); setSupplierInsights(insights);setProductCustomerRelations(await api.productCustomerRelations()) }} />}
      {view === 'products' && <Products products={products} archived={archivedProducts} refreshProducts={refreshProducts} customers={customers} relations={productCustomerRelations} projects={projects} followups={followupRows} emails={emails} tasks={tasks} timelineEvents={timelineEvents} create={() => setModal('product')} edit={product => { setSelectedProduct(product); setModal('product-edit') }} history={product => { setHistoryProduct(product); setModal('product-history') }} />}
      {view === 'relationships' && <RelationshipMatrix products={products} archived={archivedProducts} customers={customers} projects={projects} relations={productCustomerRelations} openCustomer={openCustomer} linkCustomer={setRelationProduct} relationSaved={saved => setProductCustomerRelations(rows => rows.map(row => row.id === saved.id ? saved : row))} />}
      {view === 'quotes' && <QuoteManagement quotes={quotes} orders={orders} customers={customers} projects={projects} products={products} emails={emails} create={() => { setSelectedQuote(null); setModal('quote') }} edit={quote => { setSelectedQuote(quote); setModal('quote-edit') }} revise={createQuoteRevision} convert={convertQuoteToOrder} orderSaved={saved => setOrders(rows => rows.map(row => row.id === saved.id ? saved : row))} importMailDrafts={importMailQuoteDrafts} invalidate={async quote=>{const updated=await api.updateQuote(quote.id,{status:'已失效'});setQuotes(current=>current.map(item=>item.id===updated.id?updated:item))}} />}
      {view === 'projects' && <ProjectManagement projects={projects} customers={customers} members={members} products={products} quotes={quotes} followups={followupRows} emails={emails} tasks={tasks} timelineEvents={timelineEvents} suppliers={suppliers} supplierLinks={supplierLinks} supplierRfqs={supplierRfqs} openCustomer={openCustomer} openProject={setSelectedProject} />}
      {view === 'tasks' && (reminderData?<FollowupBoard pendingCount={dashboardStatus==='loading'?undefined:tasks.filter(t=>t.status!=='Completed').length} createTask={date=>{setFocusDate(date);setModal('task')}} history={<TaskList tasks={tasks} customers={customers} openCustomer={openCustomer} pick={setEditingTask} changed={reloadTasks}/>} projects={projects} openProject={setSelectedProject} rows={sharedReminderRows} data={sharedCustomerData} openCustomer={openCustomer} openEmail={openEmail} refresh={loadReminders} refreshTasks={refreshTasksPage} reminderUnavailable={!!reminderError}/>:<section className="page"><p role="status">{crmLoading?'正在读取跟进表…':reminderError||'正在读取跟进表…'}</p><button disabled={crmLoading} onClick={()=>void refreshTasksPage()}>重新读取</button></section>)}

      {view === 'calendar' && (reminderData&&!reminderError?<ReminderCalendar tasks={tasks} commitments={tradeCommitments} extraStatus={dashboardStatus} createTask={date=>{setFocusDate(date);setModal('task')}} openTasks={()=>setView('tasks')} editTask={setEditingTask} openCommitments={()=>setView('commitments')} rows={sharedReminderRows} data={sharedCustomerData} openCustomer={openCustomer} openEmail={openEmail} refresh={loadReminders}/>:<section className="page"><p>{reminderError||'正在读取跟进日历…'}</p><button onClick={()=>void loadReminders()}>重新读取</button></section>)}
      </>}
    {currentCustomer && <CustomerDrawer key={currentCustomer.id} row={detailReminder} refreshFollowups={loadReminders} unansweredCount={reminderData?.emails.filter(email => email.customer_id === currentCustomer.id).length} customer={currentCustomer} projects={projects} quotes={quotes} followups={followupRows} products={products} emails={emails} tasks={tasks} timelineEvents={timelineEvents} suppliers={suppliers} supplierLinks={supplierLinks} close={() => {if (crmRouteId()) window.history.replaceState(null, '', '#work/crm');setDetailEdit(null);setSelected(null)}} addFollowup={() => setDetailEdit('complete')} scheduleFollowup={() => setDetailEdit('reschedule')} allowProgress={!!reminderData&&!reminderError} addQuote={() => setModal('quote')} updateStage={updateStage} editCustomer={() => setModal('customer-edit')} openEmail={openEmail} />}
    </main>
    {currentCustomer&&detailReminder&&detailEdit&&<FollowupBoard key={currentCustomer.id+detailEdit} rows={sharedReminderRows} data={sharedCustomerData} openCustomer={openCustomer} openEmail={openEmail} refresh={loadReminders} editor={{row:detailReminder,action:detailEdit}} closeEditor={()=>setDetailEdit(null)}/>}
    {selectedSupplier && <SupplierDrawer supplier={selectedSupplier} customers={customers} projects={projects} products={products} links={supplierLinks.filter(link => link.supplier_id === selectedSupplier.id)} rfqs={supplierRfqs.filter(rfq => rfq.supplier_id === selectedSupplier.id)} close={() => setSelectedSupplier(null)} changed={async () => { const [supplierRows, links, rfqs, insights] = await Promise.all([api.suppliers(), api.supplierProjectLinks(), api.supplierRfqs(), api.supplierInsights()]); setSuppliers(supplierRows); setSupplierLinks(links); setSupplierRfqs(rfqs); setSupplierInsights(insights); setSelectedSupplier(supplierRows.find(item => item.id === selectedSupplier.id) || null) }} />}
    {selectedEmail && <MailDetail email={selectedEmail} customers={customers} projects={projects} products={products} close={() => { window.history.replaceState(null, '', `${window.location.pathname}#mail`); setSelectedEmail(null) }} updateCrm={updateCrmFromEmail} linkEmail={linkEmail} createCustomer={createCustomerFromEmail} updateStatus={updateEmailStatus} openCustomer={openCustomer} />}
    {selectedProject && <ProjectWarRoom project={selectedProject} customers={customers} members={members} products={products} quotes={quotes} followups={followupRows} emails={emails} tasks={tasks} timelineEvents={timelineEvents} suppliers={suppliers} supplierLinks={supplierLinks} supplierRfqs={supplierRfqs} close={() => setSelectedProject(null)} openCustomer={openCustomer} openEmail={email => { setSelectedProject(null); setSelectedEmail(email) }} />}
    {modal === 'customer' && <CustomerEditForm customer={{id:"",company_name:"",country:"",contact_person:"",email:"",whatsapp:"",product_interest:"",customer_stage:"New",last_contact_date:"",next_followup_date:"",notes:"",created_at:""}} products={products} projects={[]} close={() => setModal(null)} submit={addCustomer} />}
    {modal === 'customer-edit' && selected && <CustomerEditForm customer={selected} products={products} projects={projects.filter(project => project.customer_id === selected.id)} close={() => setModal(null)} submit={editCustomer} />}
    {modal === 'product' && <ProductForm close={() => setModal(null)} submit={addProduct} />}
    {modal === 'product-edit' && selectedProduct && <ProductForm product={selectedProduct} close={() => setModal(null)} submit={updateProductProfile} archive={<ProductArchiveButton product={selectedProduct} products={products} refresh={async()=>{await refreshProducts();setModal(null)}}/>} />}
    {modal === 'product-history' && historyProduct && <ProductHistory product={historyProduct} archived={archivedProducts} customers={customers} relations={productCustomerRelations} projects={projects} followups={followupRows} emails={emails} tasks={tasks} timelineEvents={timelineEvents} close={() => setModal(null)} />}
    {modal === 'followup' && selected && <FollowupForm customer={selected} close={() => setModal(null)} submit={addFollowup} />}
    {modal === 'quote' && <QuoteForm customer={selected || undefined} customers={customers} projects={projects} products={products} emails={emails} close={() => setModal(null)} submit={addQuote} />}
    {modal === 'quote-edit' && selectedQuote && <QuoteForm quote={selectedQuote} customers={customers} projects={projects} products={products} emails={emails} close={() => setModal(null)} submit={payload => editQuote(selectedQuote, payload)} />}
    {editingTask&&<TaskEditor key={editingTask.id} task={editingTask} close={()=>setEditingTask(null)} changed={reloadTasks}/>}
    {modal === 'task' && <TaskForm tasks={tasks} pick={task=>{setModal(null);setEditingTask(task)}} close={() => setModal(null)} submit={addTask} customers={customers} projects={projects} products={products} initialDate={focusDate} />}
    {modal === 'review' && <DailyReviewForm close={() => setModal(null)} submit={saveDailyReview} value={dailyLog} date={focusDate} />}
    {modal === 'password' && <PasswordForm close={() => setModal(null)} />}
    {relationProduct && <ProductCustomerLinkModal product={relationProduct} customers={customers} relations={productCustomerRelations} close={() => setRelationProduct(null)} submit={linkProductCustomer} />}
    {supplierModal === 'create' && <SupplierForm close={() => setSupplierModal(null)} submit={async supplier => { const created = await api.createSupplier(supplier); setSuppliers(current => [created, ...current]); setSupplierModal(null); setSelectedSupplier(created) }} />}
    {supplierModal === 'edit' && editingSupplier && <SupplierEditForm supplier={editingSupplier} close={() => { setSupplierModal(null); setEditingSupplier(null) }} submit={async supplier => { const updated = await api.updateSupplier(editingSupplier.id, supplier); setSuppliers(current => current.map(item => item.id === updated.id ? updated : item)); setSelectedSupplier(current => current?.id === updated.id ? updated : current); setSupplierModal(null); setEditingSupplier(null) }} />}
    {supplierModal === 'link' && <SupplierLinkForm suppliers={suppliers} customers={customers} projects={projects} close={() => setSupplierModal(null)} submit={async link => { const created = await api.createSupplierProjectLink(link); setSupplierLinks(current => [created, ...current]); setSupplierModal(null) }} />}
    {supplierModal === 'rfq' && <SupplierRfqForm suppliers={suppliers} customers={customers} projects={projects} close={() => setSupplierModal(null)} submit={async rfq => { const created = await api.createSupplierRfq(rfq); setSupplierRfqs(current => [created, ...current]); setSupplierModal(null) }} />}
    <nav className="mobile-bottom-nav" aria-label="移动快捷导航"><button className={view==='dashboard'?'active':''} onClick={()=>openView('dashboard')}><Home size={19}/><span>首页</span></button><button className={customerView(view)||currentCustomer?'active':''} onClick={()=>{setSelected(null);openView('tasks')}}><Users size={19}/><span>客户</span></button><button className={view==='calendar'?'active':''} onClick={()=>openView('calendar')}><CalendarDays size={19}/><span>日历</span></button><button onClick={()=>setSidebar(true)}><Menu size={19}/><span>更多</span></button></nav>
  </div>
}

function NotificationCenter({ tasks, emails, onOpenTask, onOpenEmail, onOpenTasks, onOpenMail }: { tasks: Task[]; emails: MailEmail[]; onOpenTask: (task: Task) => void; onOpenEmail: (email: MailEmail) => void; onOpenTasks: () => void; onOpenMail: () => void }) {
  const today = new Date().toISOString().slice(0, 10)
  const todayTasks = tasks.filter(task => task.task_date === today && task.status !== 'Completed').sort((a, b) => `${a.start_time || ''}${a.title}`.localeCompare(`${b.start_time || ''}${b.title}`)).slice(0, 3)
  const newEmails = emails.filter(email => ['unread', 'new_lead'].includes(email.status)).sort((a, b) => b.received_at.localeCompare(a.received_at)).slice(0, 3)
  const total = todayTasks.length + newEmails.length
  return <section className="notification-center" aria-label="工作提醒"><div className="notification-head"><div><p>WORKSPACE ALERTS</p><h2>提醒中心</h2></div>{total > 0 && <span>{total} 项待处理</span>}</div>{todayTasks.length > 0 && <div className="notification-group"><div className="notification-group-head"><b><CircleCheck size={15}/> 今日待办</b><button onClick={onOpenTasks}>查看全部</button></div>{todayTasks.map(task => <button className="notification-row" key={task.id} onClick={() => onOpenTask(task)}><span className={`notification-symbol ${task.priority}`}><ClipboardList size={14}/></span><div><b>{task.title}</b><small>{task.start_time ? `${task.start_time} · ` : ''}{task.category} · 待完成</small></div><ChevronRight size={15}/></button>)}</div>}{newEmails.length > 0 && <div className="notification-group"><div className="notification-group-head"><b><Mail size={15}/> 新邮件</b><button onClick={onOpenMail}>查看全部</button></div>{newEmails.map(email => <button className="notification-row" key={email.id} onClick={() => onOpenEmail(email)}><span className="notification-symbol mail"><Mail size={14}/></span><div><b>{colleagueLabel(email.sender) || email.sender_name || email.sender}</b><small>{email.subject || '无主题'}</small></div><time>{email.received_at.slice(5, 10)}</time><ChevronRight size={15}/></button>)}</div>}{total === 0 && <div className="notification-empty"><CircleCheck size={20}/><b>暂时没有需要处理的提醒</b><span>今天的待办和新邮件都会显示在这里。</span></div>}</section>
}

function WorkspaceSearch({ query, customers, products, projects, emails, close, openCustomer, openProduct, openProject, openEmail }: { query: string; customers: Customer[]; products: Product[]; projects: Project[]; emails: MailEmail[]; close: () => void; openCustomer: (customer: Customer) => void; openProduct: (product: Product) => void; openProject: (customer: Customer) => void; openEmail: (email: MailEmail) => void }) {
  const needle = query.trim().toLowerCase()
  const customerMatches = customers.filter(customer => `${customer.company_name} ${customer.country} ${customer.contact_person} ${customer.product_interest} ${customer.application || ''} ${(customer.customer_tags || []).join(' ')} ${customer.customer_summary || ''}`.toLowerCase().includes(needle)).slice(0, 4)
  const productMatches = products.filter(product => `${product.product_name} ${product.product_code} ${product.category} ${product.application}`.toLowerCase().includes(needle)).slice(0, 4)
  const projectMatches = projects.map(project => ({ project, customer: customers.find(customer => customer.id === project.customer_id) })).filter(({ project, customer }) => `${project.project_name} ${project.application} ${project.stage} ${customer?.company_name || ''}`.toLowerCase().includes(needle)).slice(0, 4)
  const emailMatches = emails.filter(email => `${email.sender_name || ''} ${email.sender} ${email.subject}`.toLowerCase().includes(needle)).slice(0, 4)
  const total = customerMatches.length + productMatches.length + projectMatches.length + emailMatches.length
  const choose = (callback: () => void) => { callback(); close() }
  return <div className="workspace-search-layer" onClick={close}><section className="workspace-search-results" onClick={event => event.stopPropagation()}><div className="workspace-search-head"><b>搜索结果</b><span>{total ? `“${query.trim()}”相关结果` : '没有匹配结果'}</span><button onClick={close}><X size={16}/></button></div>{customerMatches.length > 0 && <SearchGroup title="客户">{customerMatches.map(customer => <button key={customer.id} onClick={() => choose(() => openCustomer(customer))}><Users size={15}/><div><b>{customerIdentity(customer).label}</b><span>{customer.country} · {customer.contact_person} · {customer.product_interest}</span></div><ChevronRight size={15}/></button>)}</SearchGroup>}{productMatches.length > 0 && <SearchGroup title="产品">{productMatches.map(product => <button key={product.id} onClick={() => choose(() => openProduct(product))}><Package size={15}/><div><b>{product.product_code} · {product.product_name}</b><span>{product.application}</span></div><ChevronRight size={15}/></button>)}</SearchGroup>}{projectMatches.length > 0 && <SearchGroup title="项目">{projectMatches.map(({ project, customer }) => <button key={project.id} onClick={() => customer && choose(() => openProject(customer))}><Layers3 size={15}/><div><b>{project.project_name}</b><span>{customer?.company_name || '待关联客户'} · {project.stage}</span></div><ChevronRight size={15}/></button>)}</SearchGroup>}{emailMatches.length > 0 && <SearchGroup title="邮件主题">{emailMatches.map(email => <button key={email.id} onClick={() => choose(() => openEmail(email))}><Mail size={15}/><div><b>{email.subject}</b><span>{colleagueLabel(email.sender) || email.sender_name || email.sender}</span></div><ChevronRight size={15}/></button>)}</SearchGroup>}{!total && <div className="workspace-search-empty">试试输入：客户名称、产品编号、国家、项目名称或邮件主题。</div>}</section></div>
}
function SearchGroup({ title, children }: { title: string; children: ReactNode }) { return <section className="workspace-search-group"><h2>{title}</h2>{children}</section> }

function Dashboard({ customers, projects, followups, emails, tasks, today, onOpenCRM, onOpenMail, onOpenTasks, onOpenProducts, openCustomer }: { customers: Customer[]; projects: Project[]; followups: Followup[]; emails: MailEmail[]; tasks: Task[]; today: string; onOpenCRM: () => void; onOpenMail: () => void; onOpenTasks: () => void; onOpenProducts: () => void; openCustomer: (customer: Customer) => void }) {
  const reminders = customers.filter(customer => customer.customer_stage !== 'Maintain Relationship' && customer.customer_stage !== 'Won').sort((a, b) => a.next_followup_date.localeCompare(b.next_followup_date)).slice(0, 4)
  const currentDate = new Date().toISOString().slice(0, 10)
  const todayTasks = tasks.filter(task => task.task_date === currentDate).sort((a, b) => `${a.start_time || ''}${a.title}`.localeCompare(`${b.start_time || ''}${b.title}`)).slice(0, 4)
  const pipeline = [
    ['New Inquiry', customers.filter(c => c.customer_stage === 'New' || c.customer_stage === 'New Inquiry' || c.customer_stage === 'Inquiry').length],
    ['Quotation', customers.filter(c => c.customer_stage === 'Quotation' || c.customer_stage === 'Quoted').length],
    ['Sample', customers.filter(c => c.customer_stage.includes('Sample')).length],
    ['Testing', customers.filter(c => c.customer_stage === 'Technical Testing' || c.customer_stage === 'Technical Confirmation').length],
    ['Negotiation', customers.filter(c => c.customer_stage === 'Negotiation').length], ['Won', customers.filter(c => c.customer_stage === 'Won').length],
  ]
  const samplesPending = customers.filter(c => c.customer_stage.includes('Sample')).length
  const recentUpdates = [...followups].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  const mailActions = emails.filter(email => ['unread', 'new_lead', 'linked'].includes(email.status)).slice(0, 3)
  return <section className="page dashboard"><div className="hero"><div><p className="eyebrow"><span className="pulse"/> {today}</p><h1>早上好，Zhiwu <span>✦</span></h1><p className="subhead">一眼看清客户状态、项目阶段与下一步商业机会。</p></div></div><MobileDashboardFocus tasks={todayTasks} reminders={reminders.length} emails={mailActions.length} onOpenCRM={onOpenCRM} onOpenMail={onOpenMail} onOpenTasks={onOpenTasks} onOpenProducts={onOpenProducts}/>
    <p className="section-kicker">TODAY'S SALES STATUS</p><div className="metrics metrics-six"><Metric label="客户总数" value={String(customers.length)} delta="来自 CRM 实时统计" icon={<Users/>}/><Metric label="进行中项目" value={String(projects.length)} delta="聚焦本周推进" icon={<Layers3/>}/><Metric label="报价中" value={String(pipeline[1][1])} delta="等待价格沟通" icon={<ClipboardList/>}/><Metric label="样品阶段" value={String(samplesPending)} delta="样品与付款待推进" icon={<Package/>}/><Metric label="待跟进客户" value={String(reminders.length)} delta="按下一步行动排序" icon={<Bell/>}/><Metric label="产品数量" value="5" delta="已关联客户项目" icon={<Sparkles/>}/></div>
    <section className="panel pipeline"><PanelTitle title="销售漏斗" action="进入 CRM" onAction={onOpenCRM}/><div className="pipeline-list">{pipeline.map(([label, count], index) => <button key={label} className="pipeline-step" onClick={onOpenCRM}><span className="pipeline-index">0{index + 1}</span><span>{label}</span><b>{count}</b><i style={{ width: `${Math.max(10, Number(count) / 6 * 100)}%` }}/></button>)}</div></section>
    <div className="dashboard-grid"><section className="panel tasks"><PanelTitle title="Today's Focus" action="进入每日计划" onAction={onOpenTasks}/><div>{todayTasks.length ? todayTasks.map(task => <button className="task" key={task.id} onClick={onOpenTasks}><span className={`task-box ${task.status === 'Completed' ? 'checked' : ''}`}>{task.status === 'Completed' && <Check size={13}/>}</span><span>{task.title}</span>{task.priority === 'important' && <b>重要</b>}<ChevronRight size={16}/></button>) : <p className="detail-empty">今天还没有任务，先安排一件最重要的事。</p>}</div><button className="add-line" onClick={onOpenTasks}><Plus size={17}/> 添加任务</button></section>
    <section className="panel reminders"><PanelTitle title="Customer Intelligence" action="进入 CRM" onAction={onOpenCRM}/>{reminders.map((customer, index) => <button className="reminder-row" key={customer.id} onClick={() => openCustomer(customer)}><span className={`reminder-dot ${customer.status_tone ?? (index ? 'attention' : 'warning')}`}>{customer.status_tone === 'success' ? '●' : '⚠'}</span><div><b>{customerIdentity(customer).label}</b><span>{customer.next_action?.[0] ?? customer.status_label ?? customer.customer_need ?? '安排下一步行动'}</span></div><time>{customer.next_followup_date.slice(5).replace('-', '/')}</time><ChevronRight size={16}/></button>)}</section>
    <section className="panel mail-alert-panel"><PanelTitle title="Mail Follow-up" action="进入邮件中心" onAction={onOpenMail}/>{mailActions.length ? mailActions.map(email => { const customer = customers.find(item => item.id === email.customer_id); return <div className="mail-alert" key={email.id}><Mail size={15}/><div><b>{customer?.company_name ?? email.sender_name ?? email.sender}</b><span>{customer?.next_action?.[0] ?? email.subject}</span></div><em>{email.status === 'new_lead' ? '新线索' : '待行动'}</em></div> }) : <p className="mail-alert-empty">暂无待处理业务邮件</p>}</section></div>
    <section className="panel activity"><PanelTitle title="Recent Updates" action="查看全部"/><div className="timeline">{recentUpdates.map((update, index) => { const customer = customers.find(item => item.id === update.customer_id); return <Activity key={update.id} icon={index === 1 ? <Package/> : index === 2 ? <Check/> : <Users/>} title={`${customer?.company_name ?? '客户'} · ${update.content}`} text={`Next: ${update.next_action}`} time={update.date}/>} )}</div></section>
  </section>
}

function SupplierDashboard({ suppliers, rfqs, links, insights, open, onOpenSupplier }: { suppliers: Supplier[]; rfqs: SupplierRfq[]; links: SupplierProjectLink[]; insights: SupplierInsight[]; open: () => void; onOpenSupplier: (supplier: Supplier) => void }) {
  const today = new Date().toISOString().slice(0, 10)
  const pendingReply = suppliers.filter(supplier => ['已询价', '等 TDS', '等报价', '等样品'].includes(supplier.current_status))
  const due = suppliers.filter(supplier => supplier.next_followup_date && supplier.next_followup_date <= today).sort((a, b) => String(a.next_followup_date).localeCompare(String(b.next_followup_date))).slice(0, 5)
  const activeQuotes = insights.reduce((total, item) => total + item.effective_quote_count, 0) || rfqs.filter(rfq => ['供应商已回复', '技术评估'].includes(rfq.status)).length
  return <section className="page supplier-dashboard"><div className="panel-title"><div><p className="eyebrow"><Factory size={13}/> SUPPLY CHAIN / SUPPLIERS</p><h2>供应链与供应商摘要</h2></div><button onClick={open}>进入供应商中心 <ChevronRight size={15}/></button></div><div className="supplier-summary-grid"><Metric label="供应商总数" value={String(suppliers.length)} delta="中国供应商资料库" icon={<Factory/>}/><Metric label="待供应商回复" value={String(pendingReply.length)} delta="询价、资料、报价或样品" icon={<Mail/>}/><Metric label="待获取资料" value={String(suppliers.filter(supplier => ['等 TDS', '等报价', '等样品'].includes(supplier.current_status)).length)} delta="TDS / 样品 / 报价" icon={<Paperclip/>}/><Metric label="有效报价数" value={String(activeQuotes)} delta="供应商已回复或有报价资料" icon={<ClipboardList/>}/><Metric label="本周需跟进" value={String(due.length)} delta="按下次跟进日期提醒" icon={<Bell/>}/></div><section className="panel supplier-todo-card"><PanelTitle title="供应商待办" action="查看供应商" onAction={open}/>{due.length ? due.map(supplier => <button className="reminder-row" key={supplier.id} onClick={() => onOpenSupplier(supplier)}><span className="reminder-dot warning">⚠</span><div><b>{supplier.company_name}</b><span>{supplier.next_action || supplier.current_status}</span></div><time>{String(supplier.next_followup_date).slice(5).replace('-', '/')}</time><ChevronRight size={16}/></button>) : <p className="detail-empty">本周暂无到期供应商跟进。</p>}<small className="supplier-link-count">当前有 {links.length} 条客户项目供应链协同记录</small></section></section>
}
function MobileDashboardFocus({ tasks, reminders, emails, onOpenCRM, onOpenMail, onOpenTasks, onOpenProducts }: { tasks: Task[]; reminders: number; emails: number; onOpenCRM: () => void; onOpenMail: () => void; onOpenTasks: () => void; onOpenProducts: () => void }) {
  return <section className="mobile-dashboard-focus"><div className="mobile-focus-head"><div><p className="eyebrow">TODAY'S FOCUS</p><h2>今天最重要的事</h2></div><button onClick={onOpenTasks}>查看全部 <ChevronRight size={15}/></button></div><div className="mobile-focus-list">{tasks.length ? tasks.slice(0, 3).map((task, index) => <button key={task.id} onClick={onOpenTasks}><span>{index + 1}</span><div><b>{task.title}</b><small>{task.category} · {task.status === 'Completed' ? '已完成' : '待完成'}</small></div><ChevronRight size={16}/></button>) : <button className="mobile-empty-focus" onClick={onOpenTasks}><Plus size={16}/><span>安排今天最重要的一件事</span></button>}</div><div className="mobile-quick-actions"><button onClick={onOpenMail}><Mail size={19}/><span>邮件</span><small>{emails} 待处理</small></button><button onClick={onOpenCRM}><Users size={19}/><span>客户</span><small>{reminders} 待跟进</small></button><button onClick={onOpenTasks}><CircleCheck size={19}/><span>待办</span><small>每日计划</small></button><button onClick={onOpenProducts}><Package size={19}/><span>产品</span><small>资料中心</small></button></div></section>
}
function Metric({label,value,delta,icon}:{label:string;value:string;delta:string;icon:ReactNode}) { return <div className="metric"><div className="metric-icon">{icon}</div><div><span>{label}</span><strong>{value}</strong><small>{label==='活跃客户' && <ArrowUpRight size={13}/>} {delta}</small></div></div> }
function PanelTitle({title,action,onAction}:{title:string;action:string;onAction?:()=>void}) { return <div className="panel-title"><h2>{title}</h2><button onClick={onAction}>{action}<ChevronRight size={15}/></button></div> }
function Activity({icon,title,text,time}:{icon:ReactNode;title:string;text:string;time:string}) { return <div className="activity-row"><div className="activity-icon">{icon}</div><div><b>{title}</b><span>{text}</span></div><time>{time}</time></div> }

const dateLabel = (iso: string) => new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(`${iso}T12:00:00`))
const timeLabel = (value?: string | null) => value ? value.slice(0, 5) : '全天'
const taskPriorityLabel: Record<Task['priority'], string> = { important: '🔥 重要', normal: '⭐ 普通', low: '○ 低' }
const timelineIcon: Record<TimelineEvent['event_type'], ReactNode> = { task: <Check size={15}/>, email: <Mail size={15}/>, crm: <Users size={15}/>, project: <Layers3 size={15}/>, note: <ClipboardList size={15}/> }

function Workbench({ queue, openMail }: { queue: Record<string, unknown> | null; openMail: () => void }) {
  const groups: [string, string, string][] = [['quotation', '报价阶段客户（位）', 'Quotation'], ['sample', '样品阶段客户（位）', 'Sample'], ['waiting_reply', '待处理邮件（封）', 'Reply'], ['overdue_followups', '逾期客户（位）', 'Overdue'], ['new_leads', '未关联线索邮件（封）', 'Lead']]
  if (!queue) return null
  return <section className="page workbench-page"><div className="page-heading"><div><p className="eyebrow"><Flame size={13}/> ACTION WORKBENCH</p><h2>业务队列</h2><p>按邮件和 CRM 的真实状态汇总；先处理最影响推进的事项。</p></div><button className="secondary" onClick={openMail}>打开邮件中心 <ChevronRight size={15}/></button></div><div className="workbench-grid">{groups.map(([key, label, tone]) => { const items = Array.isArray(queue[key]) ? queue[key] as { id: string; title: string; date?: string }[] : []; return <article className={`workbench-card ${tone.toLowerCase()}`} key={key}><div><b>{label}</b><span>{items.length}</span></div>{items.length ? items.slice(0, 4).map(item => <p key={item.id}><strong>{item.title}</strong><small>{item.date ? String(item.date).slice(0, 10) : '待确认日期'}</small></p>) : <em>暂无</em>}</article> })}</div></section>
}

function DailyFocus({ tasks, customers, projects, products, focusDate, today, dailyLog, setFocusDate, create, complete, review }: { tasks: Task[]; customers: Customer[]; projects: Project[]; products: Product[]; focusDate: string; today: string; dailyLog: DailyLog | null; setFocusDate: (date: string) => void; create: () => void; complete: (task: Task) => Promise<void>; review: () => void }) {
  const dailyTasks = tasks.filter(task => task.task_date === focusDate).sort((a, b) => `${a.start_time || ''}${a.title}`.localeCompare(`${b.start_time || ''}${b.title}`))
  const completed = dailyTasks.filter(task => task.status === 'Completed').length
  const rate = dailyTasks.length ? Math.round(completed / dailyTasks.length * 100) : 0
  const consecutive = (() => { const done = new Set(tasks.filter(task => task.status === 'Completed').map(task => task.task_date)); let days = 0; const cursor = new Date(`${focusDate}T12:00:00`); while (done.has(cursor.toISOString().slice(0, 10))) { days += 1; cursor.setDate(cursor.getDate() - 1) } return days })()
  const relationName = (task: Task) => customers.find(customer => customer.id === task.customer_id)?.company_name || products.find(product => product.id === task.product_id)?.product_code || projects.find(project => project.id === task.project_id)?.project_name || task.category
  return <section className="page daily-focus-page"><div className="page-heading"><div><p className="eyebrow"><CalendarDays size={13}/> DAILY FOCUS</p><h1>任务计划</h1><p>{dateLabel(focusDate)} · 把客户推进、个人任务与每天的工作记录放在同一处。</p></div><div className="date-actions"><input aria-label="选择任务日期" type="date" value={focusDate} onChange={event => setFocusDate(event.target.value)}/><button className="primary" onClick={create}><Plus size={17}/> 新建任务</button></div></div>
    <div className="focus-stats"><FocusStat icon={<CircleCheck/>} label="今日完成" value={`${completed} / ${dailyTasks.length}`} detail="已完成任务"/><FocusStat icon={<Sparkles/>} label="完成率" value={`${rate}%`} detail="聚焦最重要的行动"/><FocusStat icon={<Flame/>} label="连续打卡" value={`${consecutive} 天`} detail="完成任务自动计入"/></div>
    <div className="focus-layout"><section className="panel daily-task-panel"><PanelTitle title="今日任务" action="新建任务" onAction={create}/>{dailyTasks.length ? <div className="daily-task-list">{dailyTasks.map(task => <button className={`daily-task ${task.status === 'Completed' ? 'completed' : ''}`} key={task.id} onClick={() => void complete(task)}><span className="daily-check">{task.status === 'Completed' ? <Check size={15}/> : <Circle size={16}/>}</span><div><b>{task.title}</b><span>{taskPriorityLabel[task.priority]} · {task.category} · {relationName(task)}</span></div><time>{task.start_time ? `${timeLabel(task.start_time)}${task.end_time ? `-${timeLabel(task.end_time)}` : ''}` : '全天'}</time></button>)}</div> : <div className="focus-empty"><ClipboardList size={24}/><b>今天还没有计划</b><span>先添加一件可以推动业务的关键任务。</span><button className="primary" onClick={create}><Plus size={15}/> 新建任务</button></div>}</section>
      <section className="panel daily-review-card"><PanelTitle title="今日复盘" action={dailyLog ? '编辑复盘' : '开始复盘'} onAction={review}/>{dailyLog ? <div className="review-summary"><div><span>今日完成</span><b>{dailyLog.summary || '尚未填写'}</b></div><div><span>遇到问题</span><b>{dailyLog.problem || '尚未填写'}</b></div><div><span>明日重点</span><b>{dailyLog.tomorrow_plan || '尚未填写'}</b></div><div className="review-rating"><span>工作评分</span><b>{'★'.repeat(dailyLog.rating || 0)}{'☆'.repeat(5 - (dailyLog.rating || 0))}</b></div></div> : <div className="focus-empty review-empty"><Clock3 size={24}/><b>为今天留下一条记录</b><span>记录完成、问题与明日重点，工作轨迹才会变得可复盘。</span><button className="secondary" onClick={review}>填写今日复盘</button></div>}</section></div>
  </section>
}
function FocusStat({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) { return <article className="focus-stat"><span>{icon}</span><div><small>{label}</small><b>{value}</b><em>{detail}</em></div></article> }

function CalendarView({ tasks, events, customers, focusDate, setFocusDate, onOpenTasks }: { tasks: Task[]; events: TimelineEvent[]; customers: Customer[]; focusDate: string; setFocusDate: (date: string) => void; onOpenTasks: () => void }) {
  const [month, setMonth] = useState(() => focusDate.slice(0, 7))
  useEffect(() => setMonth(focusDate.slice(0, 7)), [focusDate])
  const first = new Date(`${month}-01T12:00:00`); const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7))
  const dates = Array.from({ length: 42 }, (_, index) => { const value = new Date(start); value.setDate(start.getDate() + index); return value.toISOString().slice(0, 10) })
  const selectedTasks = tasks.filter(task => task.task_date === focusDate).sort((a, b) => `${a.start_time || ''}${a.title}`.localeCompare(`${b.start_time || ''}${b.title}`))
  const followupEvents = customers.filter(c=>c.next_followup_date).map(c=>({id:'crm-followup-'+c.id,event_date:c.next_followup_date.slice(0,10),event_time:null,title:'跟进：'+c.company_name,event_type:'task' as const,source:'CRM 跟进日期',customer_id:c.id}))
  const calendarEvents = [...events,...followupEvents]
  const selectedEvents = calendarEvents.filter(event => event.event_date === focusDate).sort((a, b) => `${a.event_time || ''}${a.title}`.localeCompare(`${b.event_time || ''}${b.title}`))
  const moveMonth = (offset: number) => { const next = new Date(`${month}-01T12:00:00`); next.setMonth(next.getMonth() + offset); setMonth(next.toISOString().slice(0, 7)) }
  const customerName = (event: TimelineEvent) => customers.find(customer => customer.id === event.customer_id)?.company_name
  return <section className="page calendar-page"><div className="page-heading"><div><p className="eyebrow"><CalendarDays size={13}/> WORK CALENDAR</p><h1>工作日历</h1><p>来源：已保存任务、业务时间线、CRM 下次跟进日期；按日期展示，不自动生成重复任务。</p></div><button className="primary" onClick={onOpenTasks}>进入每日计划 <ChevronRight size={16}/></button></div>
    <div className="calendar-layout"><section className="panel calendar-panel"><div className="calendar-head"><button onClick={() => moveMonth(-1)} aria-label="上个月"><ChevronLeft size={18}/></button><h2>{new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long' }).format(new Date(`${month}-01T12:00:00`))}</h2><button onClick={() => moveMonth(1)} aria-label="下个月"><ChevronRight size={18}/></button></div><div className="calendar-weekdays">{['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map(day => <span key={day}>{day}</span>)}</div><div className="calendar-grid">{dates.map(day => { const dayTasks = tasks.filter(task => task.task_date === day); const dayEvents=calendarEvents.filter(event=>event.event_date===day); const isCurrentMonth = day.slice(0, 7) === month; const completed = dayTasks.filter(task => task.status === 'Completed').length; return <button key={day} className={`calendar-day ${isCurrentMonth ? '' : 'muted'} ${day === focusDate ? 'selected' : ''}`} onClick={() => setFocusDate(day)}><time>{Number(day.slice(-2))}</time>{dayTasks.slice(0, 3).map(task => <span className={task.status === 'Completed' ? 'done' : task.priority} key={task.id}>{task.status === 'Completed' ? '✓ ' : ''}{task.title}</span>)}{dayEvents.slice(0,2).map(event=><span key={event.id} title={event.source}>{event.title}</span>)}{dayEvents.length>2&&<small>另 {dayEvents.length-2} 条事件</small>}{dayTasks.length > 3 && <small>+{dayTasks.length - 3} 项任务</small>}{dayTasks.length > 0 && <em>{completed}/{dayTasks.length}</em>}</button> })}</div></section>
      <aside className="panel timeline-panel"><div className="timeline-panel-head"><div><p className="eyebrow">DAILY TIMELINE</p><h2>{dateLabel(focusDate)}</h2></div><button className="secondary" onClick={onOpenTasks}>编辑任务</button></div><div className="daily-timeline">{[...selectedTasks.map(task => ({ id: `task-${task.id}`, time: task.status === 'Completed' && task.completed_at ? new Date(task.completed_at).toTimeString().slice(0, 5) : task.start_time?.slice(0, 5), title: task.status === 'Completed' ? `完成：${task.title}` : `计划：${task.title}`, type: 'task' as const, source: task.category, customer: customers.find(customer => customer.id === task.customer_id)?.company_name })), ...selectedEvents.map(event => ({ id: event.id, time: event.event_time?.slice(0, 5), title: event.title, type: event.event_type, source: event.source, customer: customerName(event) }))].sort((a, b) => `${a.time || ''}${a.title}`.localeCompare(`${b.time || ''}${b.title}`)).map(item => <div className="timeline-event" key={item.id}><time>{item.time || '全天'}</time><span>{timelineIcon[item.type]}</span><div><b>{item.title}</b><small>{item.customer ? `${item.source} · ${item.customer}` : item.source}</small></div></div>)}</div>{!selectedTasks.length && !selectedEvents.length && <div className="focus-empty timeline-empty"><CalendarDays size={24}/><b>这一天还没有工作记录</b><span>选中日期后，可以进入每日计划添加任务。</span></div>}</aside></div>
  </section>
}

const countryFlags: Record<string, string> = { India: '🇮🇳', Philippines: '🇵🇭', Netherlands: '🇳🇱', Thailand: '🇹🇭' }
function CustomerTags({ tags = [] }: { tags?: string[] }) { return tags.length ? <div className="customer-tags">{tags.filter(tag=>!internalCustomerTag(tag)).map(tag => <span key={tag}>{tag}</span>)}</div> : null }
function isCustomerIncomplete(customer: Customer) {
  return [customer.country, customer.contact_person, customer.product_interest, customer.customer_need, customer.next_action?.[0]].some(value => !value || value === '待确认')
}
function CustomerCompleteness({ customer }: { customer: Customer }) {
  const filled = [customer.country, customer.contact_person, customer.product_interest, customer.customer_need, customer.next_action?.[0]].filter(value => value && value !== '待确认').length
  return <div className="crm-completeness" title="国家、联系人、产品、需求、下一步行动"><span>资料完整度</span><b>{filled}/5</b><i><em style={{ width: `${filled * 20}%` }}/></i></div>
}
function ValueStars({ value = 3 }: { value?: number }) { return <span className="value-stars" title={`客户价值 ${value}/5`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={12} fill={index < value ? 'currentColor' : 'none'}/>)}</span> }

function CRM({customers,allCustomers,projects,members,query,setQuery,filter,setFilter,open,create,addFollowup}:{customers:Customer[];allCustomers:Customer[];projects:Project[];members:WorkspaceMember[];query:string;setQuery:(v:string)=>void;filter:CrmFilter;setFilter:(value:CrmFilter)=>void;open:(c:Customer)=>void;create:()=>void;addFollowup:(customer:Customer)=>void}) {
  const pending = allCustomers.filter(customer => customer.customer_stage !== 'Maintain Relationship' && customer.customer_stage !== 'Won').length
  const quoted = allCustomers.filter(customer => customer.customer_stage === 'Quotation' || customer.customer_stage === 'Quoted').length
  const incomplete = allCustomers.filter(isCustomerIncomplete).length
  const overdue = allCustomers.filter(customer => customer.next_followup_date && customer.next_followup_date < new Date().toISOString().slice(0, 10)).length
  const ownerName = (customer: Customer) => members.find(member => member.user_id === customer.user_id)?.display_name || '共享客户'
  const countries = Object.entries(customers.reduce<Record<string, Customer[]>>((groups, customer) => { (groups[customer.country] ||= []).push(customer); return groups }, {}))
  return <section className="page crm"><div className="page-heading"><div><p className="eyebrow">CUSTOMER INTELLIGENCE LAYER</p><h1>外贸 CRM</h1><p>让每位客户的背景、需求、商业价值与下一步行动一目了然。</p></div><button className="primary" onClick={create}><Plus size={17}/> 新建客户</button></div><div className="crm-kpis"><span><b>{allCustomers.length}</b> 客户</span><span><b>{projects.length}</b> 进行中项目</span><span><b>{pending}</b> 待跟进</span><span><b>{quoted}</b> 报价中</span><span><b>{incomplete}</b> 待补资料</span></div>
    <section className="global-map"><div className="panel-title"><div><p className="eyebrow"><Globe2 size={13}/> GLOBAL CUSTOMERS</p><h2>全球客户分布</h2></div><span>{countries.length} 个国家 / 地区</span></div><div className="country-grid">{countries.map(([country, members]) => <div className="country-card" key={country}><b>{countryFlags[country] ?? '🌍'} {country}</b><small>{members.length} customers</small><div>{members.map(member => <button key={member.id} onClick={() => open(member)}>{member.company_name}</button>)}</div></div>)}</div></section>
    <div className="table-panel crm-card-panel"><div className="table-tools"><label><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索客户、国家、产品、应用、标签或关键词" /></label><div className="crm-filters" aria-label="CRM 筛选"><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>全部</button><button className={filter === 'incomplete' ? 'active' : ''} onClick={() => setFilter('incomplete')}>待补资料 {incomplete}</button><button className={filter === 'overdue' ? 'active' : ''} onClick={() => setFilter('overdue')}>逾期跟进 {overdue}</button></div><span className="intelligence-search">支持：客户 · 产品 · 标签 · 应用</span></div><div className="crm-cards intelligence-cards">{customers.map(customer => { const project = projects.find(item => item.customer_id === customer.id); return <article className="crm-card intelligence-card" key={customer.id}><div className="crm-card-top"><div className="customer-cell"><div className="company-avatar">{countryFlags[customer.country] ?? customer.company_name[0]}</div><div><b>{customerIdentity(customer).label}</b><span>{customer.country} · {customer.contact_person}</span></div></div><ValueStars value={customer.customer_value}/></div><div className="crm-owner"><span>共享账号 · {ownerName(customer)}</span><CustomerCompleteness customer={customer}/></div><CustomerTags tags={customer.customer_tags}/><p className="customer-summary">{customer.customer_summary}</p><div className="crm-card-status"><Stage stage={customer.customer_stage}/><span className={`status-label ${customer.status_tone ?? ''}`}>{customer.status_label ?? '跟进中'}</span></div><dl><div><dt>正在开发</dt><dd>{customer.application ?? project?.application ?? '待确认应用'}</dd></div><div><dt>关注产品</dt><dd>{customer.product_interest}</dd></div><div><dt>下一步</dt><dd>{customer.next_action?.[0] ?? customer.status_label ?? '安排下一次客户联系'}</dd></div><div><dt>最后沟通</dt><dd>{customer.last_contact_date}</dd></div></dl><div className="crm-card-actions"><button className="primary" onClick={() => open(customer)}>客户 360 <ChevronRight size={14}/></button><button onClick={() => addFollowup(customer)}>添加跟进</button></div></article> })}</div>{!customers.length && <div className="empty">没有符合当前搜索的客户。</div>}</div></section> }
function stageClass(stage: CustomerStage) { return stage.toLowerCase().replace(/\s/g, '-') }
function Stage({stage}:{stage:CustomerStage}) { return <span className={`stage ${stageClass(stage)}`}>{chineseStage[stage] || stage}</span> }
function Priority({ value }: { value?: Customer['priority'] }) { return value ? <span className={`priority ${value.toLowerCase().replace(/\s/g, '-')}`}>{value}</span> : <span className="priority medium">MEDIUM</span> }

function Products({ products, archived, refreshProducts, customers, relations, projects, followups, emails, tasks, timelineEvents, create, edit, history }: { products: Product[]; archived: ArchivedProduct[]; refreshProducts: () => Promise<void>; customers: Customer[]; relations: ProductCustomerRelation[]; projects: Project[]; followups: Followup[]; emails: MailEmail[]; tasks: Task[]; timelineEvents: TimelineEvent[]; create: () => void; edit: (product: Product) => void; history: (product: Product) => void }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'全部' | ProductProfileStatus>('全部')
  const visible = products.filter(product => (status === '全部' || (product.profile_status || '草稿') === status) && `${product.product_name} ${product.product_code} ${product.category} ${(product.technical_keywords || []).join(' ')}`.toLowerCase().includes(query.toLowerCase()))
  const confirmed = products.filter(product => product.profile_status === '已确认').length
  const actualCustomers = customers.filter(customer => customer.customer_tags?.includes('实际推进客户'))
  const historicalCustomers = customers.filter(customer => customer.customer_tags?.includes('历史项目'))
  return <section className="page products"><div className="page-heading"><div><p className="eyebrow">PRODUCT INTELLIGENCE / PROFILE LIBRARY</p><h1>产品画像库</h1><p>产品资料、技术边界与实际项目在一处维护。这里只统计明确标注的实际推进客户与历史项目，不混入待确认线索。</p></div><button className="primary" onClick={create}><Plus size={17}/> 添加产品画像</button></div><ArchivedProducts rows={archived} products={products} refresh={refreshProducts}/><div className="metrics product-profile-metrics"><Metric icon={<Package/>} label="产品总数" value={String(products.length)} delta="可复用产品资料"/><Metric icon={<Users/>} label="实际推进客户" value={String(actualCustomers.length)} delta="仅计入明确沟通过的客户"/><Metric icon={<Clock3/>} label="历史项目" value={String(historicalCustomers.length)} delta="需重新确认后再激活"/><Metric icon={<CircleCheck/>} label="已确认画像" value={String(confirmed)} delta="可用于需求侧搜索"/></div><div className="product-toolbar"><label><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索产品、编号、技术关键词" /></label><select value={status} onChange={event => setStatus(event.target.value as typeof status)}><option>全部</option><option>已确认</option><option>草稿</option></select></div><div className="products-grid">{visible.map(product => <ProductCard key={product.id} product={product} products={products} archived={archived} refreshProducts={refreshProducts} customers={customers} relations={relations} projects={projects} followups={followups} emails={emails} tasks={tasks} timelineEvents={timelineEvents} edit={edit} history={history}/>)}</div>{!visible.length && <div className="empty">没有符合条件的产品画像。</div>}</section>
}
function ProductCard({ product, products, archived, refreshProducts, customers, relations, edit, history }: { product: Product; products: Product[]; archived: ArchivedProduct[]; refreshProducts: () => Promise<void>; customers: Customer[]; relations: ProductCustomerRelation[]; projects: Project[]; followups: Followup[]; emails: MailEmail[]; tasks: Task[]; timelineEvents: TimelineEvent[]; edit: (product: Product) => void; history: (product: Product) => void }) { const confirmed = product.profile_status === '已确认'; const customerIds = new Set(relations.filter(relation => resolveProductId(relation.product_id, archived) === product.id).map(relation => relation.customer_id)); const linkedCustomers = customers.filter(customer => customerIds.has(customer.id)); const actualCustomers = linkedCustomers.filter(customer => customer.customer_tags?.includes('实际推进客户')); const historicalCustomers = linkedCustomers.filter(customer => customer.customer_tags?.includes('历史项目')); return <article className="product-card product-profile-card" onClick={() => edit(product)}><div className="product-art"><span>{product.product_code.slice(0, 2)}</span><div className="product-shape one"/><div className="product-shape two"/></div><div className="product-body"><div className="product-card-status"><span className="category">{product.category}</span><span className={`status-pill ${confirmed ? 'success' : 'warning'}`}>{product.profile_status || '草稿'}</span></div><h2>{product.product_name}</h2><code>{product.product_code}</code><p>{product.description}</p><div className="product-profile-tags">{(product.confirmed_applications || []).slice(0, 2).map(item => <span key={item}>{item}</span>)}{!(product.confirmed_applications || []).length && <span>待补应用画像</span>}</div><div className="product-profile-summary"><span>技术词 {(product.technical_keywords || []).length}</span><span>目标行业 {(product.target_industries || []).length}</span><span>证据 {(product.evidence_urls || []).length}</span></div><div className="product-customer-summary"><b>实际推进 {actualCustomers.length}</b><span>{actualCustomers.length ? actualCustomers.map(customer => customer.company_name).join(' · ') : '暂无明确标注的实际推进客户'}</span>{historicalCustomers.length > 0 && <small>历史项目：{historicalCustomers.map(customer => customer.company_name).join(' · ')}</small>}</div><div className="product-card-actions"><button className="product-history-button" type="button" onClick={event => { event.stopPropagation(); history(product) }}><Clock3 size={14}/> 客户历史</button><div onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}><ProductArchiveButton product={product} products={products} refresh={refreshProducts}/></div><span>{confirmed ? '编辑产品画像' : '完善并确认画像'}<ChevronRight size={16}/></span></div></div></article> }

function RelationshipMatrix({ products, archived, customers, projects, relations, openCustomer, linkCustomer, relationSaved }: { products: Product[]; archived: ArchivedProduct[]; customers: Customer[]; projects: Project[]; relations: ProductCustomerRelation[]; openCustomer: (customer: Customer) => void; linkCustomer: (product: Product) => void; relationSaved: (relation: ProductCustomerRelation) => void }) {
  const [notice, setNotice] = useState('')
  const fields = [
    { key: 'product_id', label: '产品', required: true, options: products.map(p => ({ value: p.id, label: p.product_code + ' · ' + p.product_name })) },
    { key: 'customer_id', label: '客户', required: true, options: customers.map(c => ({ value: c.id, label: c.company_name + (c.country ? ' · ' + c.country : '') })) },
  ]
  return <section className="page relationship-page"><div className="page-heading"><div><p className="eyebrow"><Network size={13}/> PRODUCT RELATIONSHIP</p><h1>产品 - 客户关系</h1><p>从产品视角识别正在推进的客户、应用和项目；可直接建立新的客户关联。</p></div></div>{notice && <p role="status">{notice}</p>}<div className="relationship-grid">{products.map(product => {
    const codes = new Set([product.product_code, ...archived.filter(row => resolveProductId(row.id, archived) === product.id).map(row => row.product_code)])
    const linkedIds = new Set([
      ...relations.filter(relation => resolveProductId(relation.product_id, archived) === product.id).map(relation => relation.customer_id),
      ...customers.filter(customer => codes.has(customer.product_interest) || projects.some(project => project.customer_id === customer.id && resolveProductId(project.product_id || '', archived) === product.id)).map(customer => customer.id),
    ])
    const linkedCustomers = customers.filter(customer => linkedIds.has(customer.id))
    return <article className="relationship-card" key={product.id}><div className="relationship-head"><div><code>{product.product_code}</code><h2>{product.product_name}</h2></div><span>{linkedCustomers.length} 客户</span></div><p>{product.application || product.category}</p><div className="relationship-customers">{linkedCustomers.length ? linkedCustomers.map(customer => {
      const relation = relations.find(row => row.product_id === product.id && row.customer_id === customer.id)
      return <div className="operational-record-row" key={customer.id}><button className="relationship-customer-row" type="button" onClick={() => openCustomer(customer)} title={`打开 ${customer.company_name} 客户 360`}><span>{countryFlags[customer.country] ?? '🌍'}</span><div><b>{customerIdentity(customer).label}</b><small>{customer.country} · {customer.application || '应用待确认'} · 客户 360</small></div><ChevronRight size={15}/></button>{relation && <OperationalRecordEditor resource="product_customer_relations" record={relation} title="编辑关联" subject={`${product.product_code} · ${customer.company_name}`} fields={fields} saved={updated => { relationSaved(updated); setNotice("关联已保存。") }}/>}</div>
    }) : <span className="detail-empty">尚未关联客户，请点击下方按钮添加。</span>}<button type="button" className="relationship-add" onClick={() => linkCustomer(product)}><Plus size={14}/> 关联客户</button></div></article>
  })}</div></section>
}

function ProjectManagement({ projects, customers, members, products, quotes, suppliers, supplierLinks, openCustomer, openProject }: { projects: Project[]; customers: Customer[]; members: WorkspaceMember[]; products: Product[]; quotes: Quote[]; followups: Followup[]; emails: MailEmail[]; tasks: Task[]; timelineEvents: TimelineEvent[]; suppliers: Supplier[]; supplierLinks: SupplierProjectLink[]; supplierRfqs: SupplierRfq[]; openCustomer: (customer: Customer) => void; openProject: (project: Project) => void }) {
  const activeProjects = projects.filter(project => !['Won', 'Lost'].includes(project.stage)).length
  const quotationProjects = projects.filter(project => project.stage === 'Quotation' || project.stage === 'Quoted').length
  const technicalProjects = projects.filter(project => project.stage.includes('Technical')).length
  return <section className="page projects-page"><div className="page-heading"><div><p className="eyebrow">CUSTOMER OPPORTUNITY BOARD</p><h1>商机项目推进</h1><p>一张卡是一条“客户 × 产品 × 应用”的具体商机，用于推进技术验证、样品、报价、供应协同与下一步行动。</p></div></div>
    <div className="project-kpis"><span><b>{projects.length}</b> 商机总数</span><span><b>{activeProjects}</b> 推进中</span><span><b>{technicalProjects}</b> 技术 / 样品验证</span><span><b>{quotationProjects}</b> 报价沟通</span></div>
    <div className="project-board-guide"><Layers3 size={16}/><div><b>这里管理一次具体机会，不管理产品档案。</b><span>产品资料、技术边界、适用场景和跨客户历史请在“产品中心”维护；这里仅回答这位客户的这单业务下一步怎么推进。</span></div></div>
    <div className="project-board">{projects.map(project => {
      const customer = customers.find(item => item.id === project.customer_id)
      const product = products.find(item => item.id === project.product_id || item.product_code === project.product_code)
      const quote = quotes.find(item => item.customer_id === project.customer_id && (!product || item.product_id === product.id || item.product_code === product.product_code))
      const projectSuppliers = supplierLinks.filter(link => link.project_id === project.id)
      return <article className="project-card project-war-room-entry" key={project.id} onClick={() => openProject(project)}><div className="project-card-top"><div><span className="project-label">客户商机 · {customer ? customerIdentity(customer).label : '客户待关联'}</span><h2>{project.project_name}</h2></div><Stage stage={project.stage}/></div><dl><div><dt>本次产品</dt><dd>{product?.product_code ?? project.product_code ?? '待确认'}</dd></div><div><dt>本次应用</dt><dd>{project.application}</dd></div><div><dt>当前推进</dt><dd>{project.notes || '安排下一步推进'}</dd></div><div><dt>报价状态</dt><dd>{quote ? `${quote.currency} ${quote.amount?.toLocaleString() ?? '待定'} · ${quote.status}` : '尚未创建报价'}</dd></div></dl><div className="project-supply-block"><b><Factory size={14}/> 供应链协同 · {projectSuppliers.length} 家</b>{projectSuppliers.length ? projectSuppliers.slice(0, 2).map(link => <span key={link.id}>{suppliers.find(supplier => supplier.id === link.supplier_id)?.company_name || '供应商待确认'} · {link.match_status}</span>) : <span>尚未关联供应商</span>}</div><div className="project-card-foot"><span>{customer?.next_followup_date ? `下次跟进 ${customer.next_followup_date}` : '待安排跟进'}</span><button type="button" onClick={event => { event.stopPropagation(); openProject(project) }}>进入作战室 <ChevronRight size={14}/></button>{customer && <button type="button" onClick={event => { event.stopPropagation(); openCustomer(customer) }}>客户 360 <ChevronRight size={14}/></button>}</div></article>
    })}</div>{!projects.length && <div className="empty">还没有项目，请先在 CRM 中创建客户和项目。</div>}</section>
}

type ProjectWarRoomEvent = { id: string; date: string; source: string; title: string; detail?: string; email?: MailEmail }
function ProjectWarRoom({ project, customers, members, products, quotes, followups, emails, tasks, timelineEvents, suppliers, supplierLinks, supplierRfqs, close, openCustomer, openEmail }: { project: Project; customers: Customer[]; members: WorkspaceMember[]; products: Product[]; quotes: Quote[]; followups: Followup[]; emails: MailEmail[]; tasks: Task[]; timelineEvents: TimelineEvent[]; suppliers: Supplier[]; supplierLinks: SupplierProjectLink[]; supplierRfqs: SupplierRfq[]; close: () => void; openCustomer: (customer: Customer) => void; openEmail: (email: MailEmail) => void }) {
  const customer = customers.find(item => item.id === project.customer_id)
  const product = products.find(item => item.id === project.product_id || item.product_code === project.product_code)
  const owner = customer ? members.find(member => member.user_id === customer.user_id)?.display_name || '共享客户' : '待关联客户'
  const productMatches = (productId?: string | null, productCode?: string | null) => Boolean(product && (productId === product.id || productCode === product.product_code))
  const projectQuotes = quotes.filter(quote => quote.customer_id === project.customer_id && productMatches(quote.product_id, quote.product_code))
  const projectEmails = emails.filter(email => email.project_id === project.id || (email.customer_id === project.customer_id && productMatches(email.product_id, null))).sort((left, right) => right.received_at.localeCompare(left.received_at))
  const customerFollowups = followups.filter(followup => followup.customer_id === project.customer_id).sort((left, right) => right.date.localeCompare(left.date))
  const projectTasks = tasks.filter(task => task.project_id === project.id || (task.customer_id === project.customer_id && task.product_id === product?.id)).sort((left, right) => right.task_date.localeCompare(left.task_date))
  const projectEvents = timelineEvents.filter(event => event.project_id === project.id || (event.customer_id === project.customer_id && event.product_id === product?.id))
  const projectSupplierLinks = supplierLinks.filter(link => link.project_id === project.id)
  const projectRfqs = supplierRfqs.filter(rfq => rfq.project_id === project.id)
  const activity: ProjectWarRoomEvent[] = []
  customerFollowups.forEach(followup => activity.push({ id: `followup-${followup.id}`, date: followup.date, source: '客户级跟进', title: followup.content, detail: followup.next_action ? `下一步：${followup.next_action}` : undefined }))
  projectEmails.forEach(email => activity.push({ id: `email-${email.id}`, date: email.received_at.slice(0, 10), source: `邮件 · ${mailCategoryLabels[email.category]}`, title: email.subject || '邮件沟通', detail: email.content_preview, email }))
  projectQuotes.forEach(quote => quote.created_at && activity.push({ id: `quote-${quote.id}`, date: quote.created_at.slice(0, 10), source: '报价', title: `${quote.currency} ${quote.amount?.toLocaleString() || '待定'} · ${quote.status}`, detail: `${quote.quantity} · ${quote.trade_term || '贸易条款待确认'}` }))
  projectTasks.forEach(task => activity.push({ id: `task-${task.id}`, date: task.task_date, source: task.status === 'Completed' ? '已完成任务' : '待办任务', title: task.title, detail: task.description }))
  projectEvents.forEach(event => activity.push({ id: `timeline-${event.id}`, date: event.event_date, source: event.source || '系统记录', title: event.title }))
  projectSupplierLinks.forEach(link => { const supplier = suppliers.find(item => item.id === link.supplier_id); link.created_at && activity.push({ id: `supplier-${link.id}`, date: link.created_at.slice(0, 10), source: '供应链协同', title: `${supplier?.company_name || '供应商待确认'} · ${link.match_status}`, detail: [link.sample_status, link.quote_status, link.next_action].filter(Boolean).join(' · ') || undefined }) })
  activity.sort((left, right) => right.date.localeCompare(left.date))
  const sampleSignals = [customer?.sample_status, ...projectEmails.filter(email => email.category === 'sample').map(email => `客户邮件：${email.subject || '样品相关'}`), ...projectSupplierLinks.map(link => link.sample_status).filter(Boolean)].filter(Boolean) as string[]
  const today = new Date().toISOString().slice(0, 10)
  const lastContactDays = customer?.last_contact_date ? Math.floor((Date.parse(`${today}T12:00:00`) - Date.parse(`${customer.last_contact_date}T12:00:00`)) / 86400000) : null
  const sampleStage = ['Sample', 'Sample Payment', 'Sample Payment Pending', 'Technical Testing', 'Technical Confirmation'].includes(project.stage)
  const risks = [
    !customer ? '项目尚未关联客户，无法确认联系人、跟进日和客户需求。' : null,
    customer && !customer.next_followup_date ? '未设置下一次跟进日期。' : null,
    lastContactDays !== null && lastContactDays > 7 ? `距上次客户沟通已 ${lastContactDays} 天。` : null,
    ['Quotation', 'Quoted'].includes(project.stage) && !projectQuotes.length ? '当前处于报价阶段，但没有关联到本产品的报价记录。' : null,
    sampleStage && !sampleSignals.length ? '当前处于样品或测试阶段，但未记录样品状态。' : null,
    ...projectSupplierLinks.map(link => link.current_risk).filter(Boolean),
  ].filter(Boolean) as string[]
  return <div className="drawer-layer"><aside className="drawer project-war-room"><button className="close" onClick={close}><X size={20}/></button><div className="war-room-head"><p className="eyebrow"><Layers3 size={13}/> OPPORTUNITY WAR ROOM</p><div><span>{customer ? customerIdentity(customer).label : '客户待关联'}</span><Stage stage={project.stage}/></div><h2>{project.project_name}</h2><p>这是一条具体商机；全部内容只来自已关联的客户、项目、邮件、任务、报价与供应链记录。</p></div><div className="war-room-command"><div><span>当前阶段</span><b>{stageLabels[project.stage]}</b></div><div><span>负责人</span><b>{owner} <small>（继承客户归属）</small></b></div><div><span>下一步</span><b>{customer?.next_action?.[0] || project.notes || '待补充'}</b></div><div><span>截止日</span><b>{customer?.next_followup_date || '未设置'}</b></div></div><div className="war-room-actions">{customer && <button className="primary" onClick={() => openCustomer(customer)}>打开客户 360 <ChevronRight size={15}/></button>}<button className="secondary" onClick={close}>返回项目推进</button></div><section className="war-room-section"><h3>客户需求与本次应用</h3><div className="war-room-grid"><div><span>客户需求</span><b>{customer?.customer_need || customer?.requirements?.join('；') || '尚未记录'}</b></div><div><span>本次应用</span><b>{project.application || customer?.application || '待确认'}</b></div><div><span>关联产品</span><b>{product ? `${product.product_code} · ${product.product_name}` : project.product_code || '待确认'}</b></div><div><span>项目说明</span><b>{project.notes || '尚未记录'}</b></div></div></section><section className="war-room-section"><h3>报价、样品、测试与付款</h3><div className="war-room-status-grid"><div><span>报价</span><b>{projectQuotes.length ? projectQuotes.map(quote => `${quote.currency} ${quote.amount?.toLocaleString() || '待定'} · ${quote.status}`).join('；') : '未关联报价'}</b></div><div><span>样品 / 测试</span><b>{sampleSignals.length ? sampleSignals.join('；') : '尚未记录'}</b></div><div><span>付款相关邮件</span><b>{projectEmails.filter(email => email.category === 'payment').length ? `${projectEmails.filter(email => email.category === 'payment').length} 封已关联` : '未关联付款邮件'}</b></div><div><span>供应商 RFQ</span><b>{projectRfqs.length ? projectRfqs.map(rfq => `${rfq.rfq_number} · ${rfq.status}`).join('；') : '未创建'}</b></div></div></section><section className="war-room-section"><h3>供应协同</h3>{projectSupplierLinks.length ? <div className="war-room-supplier-list">{projectSupplierLinks.map(link => { const supplier = suppliers.find(item => item.id === link.supplier_id); return <article key={link.id}><b>{supplier?.company_name || '供应商待确认'} · {link.match_status}</b><span>{[link.reference_product, link.quote_status, link.sample_status].filter(Boolean).join(' · ') || '报价、样品状态待补'}</span><small>{link.next_action || link.technical_match_notes || '暂无下一步记录'}</small></article> })}</div> : <p className="detail-empty">尚未关联供应商；如需国内供货、询价或送样，可在供应商中心建立协同。</p>}</section><section className="war-room-section"><h3>风险提示</h3>{risks.length ? <div className="war-room-risks">{risks.map(risk => <p key={risk}>⚠ {risk}</p>)}</div> : <p className="war-room-ok">当前已关联记录中未触发规则风险；这不等于客户已经确认采购或测试通过。</p>}</section><section className="war-room-section"><h3>业务时间线</h3><p className="war-room-caption">客户级跟进未必专属于本项目，已单独标注；其余内容仅取项目或客户+产品的关联记录。</p>{activity.length ? <div className="war-room-timeline">{activity.map(item => <article key={item.id}><time>{item.date}</time><div><small>{item.source}</small><b>{item.title}</b>{item.detail && <p>{item.detail}</p>}{item.email && <button type="button" onClick={() => openEmail(item.email!)}>打开邮件 <ChevronRight size={14}/></button>}</div></article>)}</div> : <p className="detail-empty">尚无已关联的邮件、跟进、报价、任务或供应协同记录。</p>}</section></aside></div>
}

function SupplierCenter({ suppliers, links, rfqs, insights, open, edit, remove, create, link, createRfq }: { suppliers: Supplier[]; links: SupplierProjectLink[]; rfqs: SupplierRfq[]; insights: SupplierInsight[]; open: (supplier: Supplier) => void; edit: (supplier: Supplier) => void; remove: (supplier: Supplier) => void; create: () => void; link: () => void; createRfq: () => void }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('全部')
  const [exportFilter, setExportFilter] = useState('全部')
  const [materialFilter, setMaterialFilter] = useState('全部')
  const today = new Date().toISOString().slice(0, 10)
  const visible = suppliers.filter(supplier => {
    const search = `${supplier.company_name} ${supplier.english_name || ''} ${supplier.province || ''} ${supplier.city || ''} ${supplier.main_phone || ''} ${supplier.main_email || ''} ${supplier.wechat || ''} ${(supplier.product_keywords || []).join(' ')} ${(supplier.supplier_tags || []).join(' ')}`.toLowerCase().includes(query.toLowerCase())
    const insight = insights.find(item => item.supplier_id === supplier.id)
    const materialsMatch = materialFilter === '全部' || (materialFilter === '有 TDS' && Boolean(insight?.tds_count)) || (materialFilter === '可供样' && Boolean(insight?.sample_available)) || (materialFilter === '有有效报价' && Boolean(insight?.effective_quote_count))
    return search && materialsMatch && (status === '全部' || supplier.current_status === status) && (exportFilter === '全部' || supplier.export_status === exportFilter)
  })
  const documentsHint = (supplier: Supplier) => { const insight = insights.find(item => item.supplier_id === supplier.id); return `${insight?.document_count || 0} 份资料 · TDS ${insight?.tds_count || 0} · 报价 ${insight?.effective_quote_count || 0}` }
  return <section className="page supplier-page"><div className="page-heading"><div><p className="eyebrow"><Factory size={13}/> SUPPLIER INTELLIGENCE</p><h1>供应商中心</h1><p>中国供应商资料库 · 将客户项目、供应商能力、询价、资料和样品推进到同一条链路。</p></div><div className="supplier-page-actions"><button onClick={link}>关联客户项目</button><button onClick={createRfq}>创建供应商询价</button><button className="primary" onClick={create}><Plus size={17}/> 新增供应商</button></div></div><div className="supplier-kpis"><span><b>{suppliers.length}</b> 供应商</span><span><b>{suppliers.filter(supplier => ['等 TDS', '等报价', '等样品'].includes(supplier.current_status)).length}</b> 待资料</span><span><b>{suppliers.filter(supplier => supplier.next_followup_date && supplier.next_followup_date <= today).length}</b> 到期跟进</span><span><b>{links.length}</b> 项目协同</span><span><b>{rfqs.filter(rfq => rfq.status !== '关闭').length}</b> 进行中 RFQ</span></div><section className="table-panel supplier-list-panel"><div className="table-tools supplier-tools"><label><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索公司、联系人、产品、地区、电话、邮箱或关键词"/></label><select value={status} onChange={event => setStatus(event.target.value)}><option>全部</option>{['待联系','已询价','等 TDS','等报价','等样品','技术评估','已合作','暂停','淘汰'].map(value => <option key={value}>{value}</option>)}</select><select value={exportFilter} onChange={event => setExportFilter(event.target.value)}><option>全部</option><option>可出口</option><option>不可出口</option><option>待确认</option></select><select value={materialFilter} onChange={event => setMaterialFilter(event.target.value)}><option>全部</option><option>有 TDS</option><option>可供样</option><option>有有效报价</option></select></div><div className="supplier-grid">{visible.map(supplier => { const insight = insights.find(item => item.supplier_id === supplier.id); return <article className="supplier-card" key={supplier.id}><div className="supplier-card-top"><div className="company-avatar"><Factory size={16}/></div><div><b>{supplier.company_name}</b><span>{supplier.city || supplier.province || supplier.country} · {supplier.supplier_type} · {supplier.export_status}</span></div><Stage stage={supplier.current_status as CustomerStage}/></div><div className="supplier-tags">{(supplier.product_keywords || []).slice(0, 4).map(tag => <span key={tag}>{tag}</span>)}</div><dl><div><dt>联系人 / 联系方式</dt><dd>{supplier.main_phone || supplier.main_email || supplier.wechat || '待补充'}</dd></div><div><dt>下一步</dt><dd>{supplier.next_action || '待确认下一步'}</dd></div><div><dt>下次跟进</dt><dd className={supplier.next_followup_date && supplier.next_followup_date <= today ? 'due' : ''}>{supplier.next_followup_date || '未设置'}</dd></div><div><dt>供应链协同</dt><dd>{insight?.project_link_count ?? links.filter(linkItem => linkItem.supplier_id === supplier.id).length} 个客户项目 · {documentsHint(supplier)}{insight?.sample_available ? ' · 可供样' : ''}</dd></div></dl><div className="supplier-card-foot"><span>{supplier.risk_notes ? '⚠ 有风险备注' : supplier.current_status}</span><div className="supplier-card-actions"><button className="secondary" onClick={() => edit(supplier)}>编辑</button><button className="danger" onClick={() => remove(supplier)}>删除</button><button className="primary" onClick={() => open(supplier)}>供应商 360 <ChevronRight size={14}/></button></div></div></article> })}</div>{!visible.length && <div className="empty">没有符合筛选条件的供应商。</div>}</section></section>
}

function SupplierDrawer({ supplier, customers, projects, products, links, rfqs, close, changed }: { supplier: Supplier; customers: Customer[]; projects: Project[]; products: Product[]; links: SupplierProjectLink[]; rfqs: SupplierRfq[]; close: () => void; changed: () => Promise<void> }) {
  const [contacts, setContacts] = useState<SupplierContact[]>([]); const [supplierProducts, setSupplierProducts] = useState<SupplierProduct[]>([]); const [followups, setFollowups] = useState<SupplierFollowup[]>([]); const [documents, setDocuments] = useState<SupplierDocument[]>([]); const [busy, setBusy] = useState(false)
  const load = async () => { const [contactRows, productRows, followupRows, documentRows] = await Promise.all([api.supplierContacts(supplier.id), api.supplierProducts(supplier.id), api.supplierFollowups(supplier.id), api.supplierDocuments(supplier.id)]); setContacts(contactRows); setSupplierProducts(productRows); setFollowups(followupRows); setDocuments(documentRows) }
  useEffect(() => { void load().catch(error => console.error('Unable to load supplier 360:', error)) }, [supplier.id])
  const customerName = (id: string) => customers.find(customer => customer.id === id)?.company_name || '受权限限制的客户'
  const projectName = (id: string) => projects.find(project => project.id === id)?.project_name || '项目待确认'
  const submit = async (work: () => Promise<void>) => { setBusy(true); try { await work(); await load(); await changed() } catch (error) { alert(error instanceof Error ? error.message : '保存失败，请稍后重试。') } finally { setBusy(false) } }
  return <div className="drawer-layer"><aside className="drawer supplier-drawer"><button className="close" onClick={close}><X size={20}/></button><div className="drawer-head"><div className="company-avatar large"><Factory size={22}/></div><div><p>SUPPLIER 360</p><h2>{supplier.company_name}</h2><Stage stage={supplier.current_status as CustomerStage}/></div></div><div className="supplier-contact-strip"><span>{supplier.english_name || '英文名待确认'}</span><span>{supplier.main_phone || '电话待确认'}</span><span>{supplier.main_email || '邮箱待确认'}</span></div><section className="detail-section"><h3>基础信息</h3><div className="contact-grid"><div><span>公司类型</span><b>{supplier.supplier_type}</b></div><div><span>出口能力</span><b>{supplier.export_status}</b></div><div><span>地区 / 地址</span><b>{[supplier.country, supplier.province, supplier.city, supplier.address].filter(Boolean).join(' · ') || '待确认'}</b></div><div><span>官网</span><b>{supplier.website || '待确认'}</b></div></div><CustomerTags tags={supplier.supplier_tags}/><div className="next-action"><Factory size={17}/><div><span>下一步</span><b>{supplier.next_action || '待确认'}</b></div><time>{supplier.next_followup_date || '未设置日期'}</time></div>{supplier.risk_notes && <div className="supplier-risk">风险备注：{supplier.risk_notes}</div>}</section><section className="detail-section"><h3>联系人</h3>{contacts.map(contact => <div className="supplier-detail-row" key={contact.id}><b>{contact.name}{contact.is_primary ? ' · 主要联系人' : ''}</b><span>{[contact.title, contact.mobile || contact.phone, contact.email, contact.wechat].filter(Boolean).join(' · ')}</span></div>)}<form className="supplier-inline-form" onSubmit={event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; void submit(async () => { await api.createSupplierContact({ supplier_id: supplier.id, name: values.name, title: values.title || null, mobile: values.mobile || null, phone: null, email: values.email || null, wechat: values.wechat || null, whatsapp: null, responsible_products: values.responsible_products || null, is_primary: values.is_primary === 'on', notes: null }); event.currentTarget.reset() }) }}><Field label="姓名 *" name="name" required/><Field label="职务" name="title"/><Field label="手机" name="mobile"/><Field label="邮箱" name="email"/><Field label="微信" name="wechat"/><Field label="负责产品" name="responsible_products"/><label className="checkbox-field"><input type="checkbox" name="is_primary"/> 主要联系人</label><button className="secondary" disabled={busy}>新增联系人</button></form></section><section className="detail-section"><h3>产品能力</h3>{supplierProducts.map(item => <div className="supplier-detail-row" key={item.id}><b>{item.product_name}</b><span>{item.reference_model ? `参考：${item.reference_model} · ` : ''}{item.application || '应用待确认'} · NL 牌号：{item.nl_status}</span><small>{item.technical_summary || '技术指标待供应商资料确认'}</small></div>)}<form className="supplier-inline-form" onSubmit={event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; void submit(async () => { await api.createSupplierProduct({ supplier_id: supplier.id, product_name: values.product_name, internal_keywords: values.internal_keywords.split(/[,，]/).map(value => value.trim()).filter(Boolean), nl_product_id: null, nl_status: '无 / 待确认', reference_model: values.reference_model || null, application: values.application || null, technical_summary: values.technical_summary || null, customizable: '待确认', sample_available: '待确认', capacity: null, moq: null, standard_lead_time: null, packaging: null, export_capacity: '待确认', notes: '供应商产品，尚未创建正式 NL 牌号。' }); event.currentTarget.reset() }) }}><Field label="供应商产品 *" name="product_name" required/><Field label="内部关键词" name="internal_keywords"/><Field label="参考 / 对标型号" name="reference_model"/><Field label="应用领域" name="application"/><label className="wide">技术指标摘要<textarea name="technical_summary" placeholder="仅记录供应商正式资料；无资料则保持待确认。"/></label><button className="secondary" disabled={busy}>新增供应商产品</button></form></section><section className="detail-section"><h3>资料中心</h3><div className="document-list">{documents.map(document => <div className="operational-record-row" key={document.id}><button className="supplier-document-preview" onClick={() => void api.supplierDocumentPreview(document.id).then(result => window.open(result.url, '_blank', 'noopener,noreferrer')).catch(error => alert(error instanceof Error ? error.message : '无法打开资料'))}><Paperclip size={15}/><div><b>{document.document_type} · {document.file_name}</b><small>{document.source} · {new Date(document.uploaded_at).toLocaleDateString('zh-CN')}</small>{document.internal_notes && <small>{document.internal_notes}</small>}</div><ChevronRight size={15}/></button><OperationalRecordEditor resource="supplier_documents" record={document} title="编辑资料" subject={document.file_name} fields={supplierDocumentFields} saved={async saved => { setDocuments(rows => rows.map(row => row.id === saved.id ? saved : row)); await changed() }}/></div>)}</div><form className="supplier-upload-form" onSubmit={event => { event.preventDefault(); const values = new FormData(event.currentTarget); const file = values.get('file'); if (!(file instanceof File) || !file.size) return alert('请选择资料文件。'); void submit(async () => { await api.uploadSupplierDocument({ supplier_id: supplier.id, document_type: String(values.get('document_type')) as SupplierDocument['document_type'], file, source: '手动上传', internal_notes: String(values.get('internal_notes') || '') || undefined }); event.currentTarget.reset() }) }}><select name="document_type" defaultValue="TDS"><option>TDS</option><option>SDS</option><option>COA</option><option>报价单</option><option>产品图片</option><option>认证文件</option><option>邮件附件</option><option>其他资料</option></select><input name="file" type="file"/><input name="internal_notes" placeholder="内部备注（可选）"/><button className="secondary" disabled={busy}>上传资料</button></form></section><section className="detail-section"><h3>客户项目协同</h3>{links.map(link => <div className="supplier-detail-row" key={link.id}><b>{customerName(link.customer_id)} · {projectName(link.project_id)}</b><span>{link.match_status} · {link.reference_product || '参考型号待确认'} · {link.next_followup_date || '未设跟进日期'}</span><small>{link.current_risk || link.technical_match_notes || '技术匹配待确认'}</small></div>)}{rfqs.map(rfq => <div className="supplier-detail-row" key={rfq.id}><b>{rfq.rfq_number} · {rfq.demand_product}</b><span>{rfq.status} · {customerName(rfq.customer_id)} · {rfq.next_followup_date || '未设跟进日期'}</span></div>)}</section><section className="detail-section"><h3>沟通与跟进</h3>{followups.map(followup => <div className="note" key={followup.id}><time>{followup.date} · {followup.channel} · {followup.status}</time><p>{followup.content}</p><small>{followup.conclusion || ''}{followup.next_action ? ` · 下一步：${followup.next_action}` : ''}</small></div>)}<form className="supplier-followup-form" onSubmit={event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; void submit(async () => { await api.createSupplierFollowup({ supplier_id: supplier.id, date: values.date, channel: values.channel as SupplierFollowup['channel'], content: values.content, conclusion: values.conclusion || null, next_action: values.next_action || null, next_followup_date: values.next_followup_date || null, owner_name: null, status: values.status as SupplierFollowup['status'], create_task: values.create_task === 'on' }); event.currentTarget.reset() }) }}><div className="form-grid"><label>日期 *<input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required/></label><label>沟通方式<select name="channel"><option>微信</option><option>邮件</option><option>电话</option><option>会议</option><option>报价</option><option>样品</option><option>技术确认</option><option>其他</option></select></label><label>当前状态<select name="status" defaultValue={supplier.current_status}>{['待联系','已询价','等 TDS','等报价','等样品','技术评估','已合作','暂停','淘汰'].map(value => <option key={value}>{value}</option>)}</select></label><label>下次跟进<input name="next_followup_date" type="date" defaultValue={supplier.next_followup_date || ''}/></label><label className="wide">沟通内容 *<textarea name="content" required/></label><label className="wide">当前结论<textarea name="conclusion"/></label><label className="wide">下一步<textarea name="next_action"/></label><label className="checkbox-field"><input type="checkbox" name="create_task" defaultChecked/> 同步到每日计划</label></div><div className="form-actions"><button className="primary" disabled={busy}>保存供应商跟进</button></div></form></section></aside></div>
}

function ImportInbox({ customers, afterApplied }: { customers: Customer[]; afterApplied: () => Promise<void> }) {
  const [raw, setRaw] = useState('')
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [batch, setBatch] = useState<ImportBatch | null>(null)
  const [batches, setBatches] = useState<ImportBatch[]>([])
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [fileName, setFileName] = useState('')
  const [phase, setPhase] = useState('')
  const loadBatches = async () => setBatches(await api.imports())
  useEffect(() => { void loadBatches().catch(reason => console.info('Import history is waiting for its database migration.', reason)) }, [])
  const createPreview = async (text = raw) => {
    setError(''); setPreview(null); setBatch(null); setSelectedCustomerId('')
    let payload: Record<string, unknown>
    try { payload = JSON.parse(text.replace(/^\uFEFF/, "")) as Record<string, unknown> } catch { setError('JSON 格式无效。请复制完整的数据包，不要带 Markdown 代码围栏。'); return }
    setBusy(true)
    try {
      const result = await api.previewImport(payload)
      setPreview(result.preview); setBatch(result.batch)
      if (result.preview.customer_match?.customer_id) setSelectedCustomerId(result.preview.customer_match.customer_id)
      await loadBatches().catch(() => setNotice('预览已生成，历史记录暂时未能刷新。'))
    } catch (reason) { setError(reason instanceof Error ? reason.message : '暂存校验失败，请检查 JSON。') } finally { setBusy(false) }
  }
  const openFile = async (file: File) => {
    setFileName(file.name); setPreview(null); setBatch(null); setError(''); setNotice('')
    if (file.size > 2 * 1024 * 1024) { setError('文件超过 2 MB，请拆分后导入。'); return }
    try { const text = await file.text(); setRaw(text); await createPreview(text) }
    catch { setError('文件读取失败，请重新选择。') }
  }
  const apply = async () => {
    if (!batch || !preview?.safe_review?.ready || busy) return
    setBusy(true); setError(''); setNotice(''); setPhase('正在提交，请勿重复点击…')
    try {
      await api.applyImport(batch.id, { confirm_company_match: (preview.supplier_match || preview.customer_match)?.requires_confirmation || false, selected_customer_id: selectedCustomerId || undefined })
      setBatch(null); setPreview(null); setRaw('')
      setNotice('已成功写入 CRM。只更新预览字段，联系日期保持不变。')
      setPhase('已写入，正在刷新相关页面…')
      const results = await Promise.allSettled([afterApplied(), loadBatches()])
      if (results.some(result => result.status === 'rejected')) setNotice('已成功写入 CRM，但部分页面刷新失败。请刷新页面查看，不要重复提交。')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '提交未完成。'
      setError(message + ' 如遇网络超时，请先检查下方导入记录，确认是否已导入后再操作。')
      await loadBatches().catch(() => {})
    } finally { setBusy(false); setPhase('') }
  }
  const revert = async (item: ImportBatch) => {
    if (!confirm(`撤销 ${item.source_reference || '这次导入'} 的业务影响？不会硬删除业务数据。`)) return
    setBusy(true); setError('')
    try { const result = await api.revertImport(item.id); await afterApplied(); await loadBatches(); alert(result.message) } catch (reason) { setError(reason instanceof Error ? reason.message : '撤销失败，请稍后重试。') } finally { setBusy(false) }
  }
  const alreadySaved = Boolean(preview?.safe_review?.customer_id && preview.safe_review.changes.length === 0 && preview.safe_review.blocked_reasons.length === 1 && preview.safe_review.blocked_reasons[0] === '没有需要更新的非空字段。')
  const matchedCustomer = customers.find(customer => customer.id === preview?.safe_review?.customer_id)
  const isSupplierImport = Boolean(preview?.supplier_match)
  const match = preview?.supplier_match || preview?.customer_match
  const requiresCustomerChoice = !isSupplierImport && (match?.kind === 'internal_forwarder' || match?.kind === 'company_ambiguous')
  return <section className="page import-page"><div className="page-heading"><div><p className="eyebrow"><Inbox size={13}/> AI IMPORT INBOX</p><h1>更新客户资料</h1><p>选择准备好的资料文件，查看补充内容，再保存到客户档案。</p></div></div>
    <div className="import-safety"><CircleHelp size={17}/><div><b>先核对客户，再保存资料</b><span>已保存的相同资料无需重复操作，可以直接继续下一个文件。</span></div></div>
    {notice && <div className="import-safety" role="status">{notice}</div>}{busy && <p role="status">{phase || '正在处理…'}</p>}<div className="import-layout"><div className="import-editor panel"><div className="panel-title"><div><p className="eyebrow">STEP 1</p><h2>选择导入文件</h2><ImportHelp/></div></div><label className="import-file-picker">选择资料文件（可多选）<input type="file" accept=".json,application/json" multiple disabled={busy} onChange={event => { const files = Array.from(event.target.files || []); event.target.value = ''; if (!files.length) return; setNotice(''); setPendingFiles(files.slice(1)); void openFile(files[0]) }} /></label>{fileName && <p>{fileName}</p>}{pendingFiles.length > 0 && <button disabled={busy} onClick={() => { const [next, ...rest] = pendingFiles; setPendingFiles(rest); void openFile(next) }}>继续下一个文件（剩余 {pendingFiles.length} 个）</button>}<p>选文件后会自动显示客户和补充内容。</p><details><summary>查看原始内容／手动粘贴</summary><textarea disabled={busy} value={raw} onChange={event => { setRaw(event.target.value); setPreview(null); setBatch(null) }} spellCheck={false} placeholder={'{\n  "schema_version": "zhiwu-os-import/v1",\n  "intent": "upsert_customer_and_followup",\n  ...\n}'} /><p>本通道保留联系日期，不自动创建产品、项目或任务。请先查看每个字段的现有值与拟更新值。</p><button className="primary" disabled={busy || !raw.trim()} onClick={() => void createPreview()}><RefreshCw size={16}/> {busy ? '处理中…' : '校验并生成预览'}</button></details>{error && <div className="login-error" role="alert">{error}</div>}</div>
      <div className="import-preview panel"><div className="panel-title"><div><p className="eyebrow">STEP 2</p><h2>确认客户资料</h2></div>{batch && <span className="draft-badge">{alreadySaved ? '无需重复保存' : '尚未保存'}</span>}</div>{!preview ? <div className="focus-empty"><Inbox size={23}/><b>等待导入数据</b><span>系统会先告诉你将新增或更新哪些业务记录。</span></div> : alreadySaved ? <div className="import-safety" role="status"><div><b>{matchedCustomer?.company_name || '这位客户'}：这份资料已保存</b><p>内容与客户档案一致，不需要再保存。点击左侧“继续下一个文件”即可。</p></div></div> : <><div className={`import-match ${match?.kind || ''}`}>{matchedCustomer && <h3>{matchedCustomer.company_name}</h3>}<b>{isSupplierImport ? '供应商匹配' : '客户匹配'}：{match?.kind === 'email_exact' ? '邮箱精确匹配' : match?.kind === 'company_manual_review' ? '公司名称待确认' : match?.kind === 'company_ambiguous' ? '公司名称存在歧义' : match?.kind === 'internal_forwarder' ? '内部同事转发' : isSupplierImport ? '将新建供应商' : '将新建客户'}</b><span>{match?.message}</span></div>{requiresCustomerChoice && <label className="import-select">选择真实客户<select value={selectedCustomerId} onChange={event => setSelectedCustomerId(event.target.value)}><option value="">请选择客户</option>{customers.map(customer => <option key={customer.id} value={customer.id}>{customer.company_name} · {customer.country} · {customer.contact_person}</option>)}</select></label>}{!isSupplierImport && match?.kind === 'company_manual_review' && <label className="import-select">确认要更新的客户<select value={selectedCustomerId} onChange={event => setSelectedCustomerId(event.target.value)}>{match.candidates.map(customer => <option key={customer.id} value={customer.id}>{customer.company_name} · {customer.email || '无邮箱'}</option>)}</select></label>}<div className="import-actions">{preview.actions.map((action, index) => <div key={`${action.entity}-${index}`}><span className={action.action === '更新' ? 'update' : ''}>{action.action}</span><b>{action.entity}</b><p>{action.label}</p></div>)}</div>{preview.uncertain_fields.length > 0 && <p className="import-uncertain">待你确认：{preview.uncertain_fields.join('、')}</p>}<section className="import-field-preview"><h3>本次补充内容</h3><p>{preview.safe_review?.date_policy||'此批次需要重新预览。'}</p>{preview.safe_review?.blocked_reasons.map(reason=><p key={reason} role="alert">{reason}</p>)}<div className="table-wrap"><table><thead><tr><th>资料项目</th><th>原有内容</th><th>保存后的内容</th></tr></thead><tbody>{preview.safe_review?.changes.map(change=><tr key={change.field}><td>{change.field === 'customer_background' ? '客户背景' : change.field}</td><td>{String(change.before??'未记录')}</td><td>{String(change.after??'未记录')}</td></tr>)}</tbody></table></div></section><button className="primary" disabled={busy||!preview.safe_review?.ready} title={preview.safe_review?.ready?'按预览提交客户字段订正':'尚未通过完整匹配与字段核验'} onClick={() => void apply()}><Check size={16}/> {busy ? '正在处理…' : '保存到客户档案'}</button></>}</div></div>
    <div className="panel import-history"><div className="panel-title"><div><p className="eyebrow">AUDIT LOG</p><h2>导入记录与撤销</h2><p>客户字段订正使用事务提交；预览后或导入后有其他修改时会阻止提交或撤销。旧导入、未匹配记录及含产品/项目/任务的混合包仍需人工核对。</p></div><span>保留历史，不硬删除业务数据</span></div>{batches.length ? <div className="import-history-list">{batches.map(item => <div key={item.id}><div><b>{item.source_reference || '未命名导入'}</b><span>{item.source_date || item.created_at.slice(0, 10)} · {item.source_type || 'chat_summary'}</span></div><em className={`import-status ${item.status}`}>{item.status === 'draft' ? '草稿' : item.status === 'applied' ? '已导入' : item.status === 'reverted' ? '已撤销' : '失败'}</em>{item.status === 'applied' && <button disabled={busy||item.preview?.safe_review?.version!=='reviewed-customer/v1'} title="只可撤销新事务通道记录；后续已修改时会阻止覆盖" onClick={() => void revert(item)}>撤销本次影响</button>}</div>)}</div> : <p className="detail-empty">暂无导入记录。每次校验都会创建一份可追溯的暂存草稿。</p>}</div>
  </section>
}

const mailCategoryLabels: Record<MailEmail['category'], string> = { customer_inquiry: '客户询盘', technical: '技术讨论', quotation: '报价相关', sample: '样品相关', payment: '付款相关', other: '其他' }
const mailStatusLabels: Record<MailEmail['status'], string> = { unread: '待跟进', new_lead: '新线索', linked: '已关联', followup_created: '已创建跟进', completed: '已处理' }

function isAliMailSystemNotification(email: MailEmail) {
  const senderName = (email.sender_name || '').trim().toLowerCase()
  const subject = (email.subject || '').trim().toLowerCase()
  return senderName.includes('阿里邮箱') && (subject.includes('系统通知') || subject.includes('密码提醒'))
}

function emailCustomerSuggestion(email: MailEmail, customers: Customer[]) {
  if (email.customer_id || email.is_internal_sender || isAliMailSystemNotification(email)) return null
  const sender = email.sender.trim().toLowerCase()
  const domain = sender.split('@')[1]?.split('.')[0] || ''
  const name = (email.sender_name || '').trim().toLowerCase()
  const exact = customers.find(customer => customer.email.trim().toLowerCase() === sender)
  if (exact) return { customer: exact, confidence: '高', reason: '发件人邮箱与客户档案完全一致' }
  const named = customers.find(customer => name && customer.contact_person.toLowerCase().includes(name))
  if (named) return { customer: named, confidence: '中', reason: '发件人姓名与客户联系人一致' }
  const company = customers.find(customer => domain.length > 2 && customer.company_name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(domain.replace(/[^a-z0-9]/g, '')))
  return company ? { customer: company, confidence: '中', reason: '邮箱域名与客户公司名称相符' } : null
}

function emailCrmSuggestion(email: MailEmail) {
  const byCategory: Record<MailEmail['category'], { stage: CustomerStage; action: string }> = {
    quotation: { stage: 'Quotation', action: '确认报价范围、数量、贸易条款及客户回复时间。' },
    sample: { stage: 'Sample Payment', action: '确认样品规格、寄送地址、付款与签收安排。' },
    payment: { stage: 'Sample Payment', action: '核对付款状态，并安排后续样品或订单动作。' },
    technical: { stage: 'Technical Discussion', action: '确认技术参数、应用工艺及需补充的资料。' },
    customer_inquiry: { stage: 'New Inquiry', action: '确认客户需求、规格、数量和预计采购时间。' },
    other: { stage: 'New Inquiry', action: '人工确认此邮件是否需要转为业务行动。' },
  }
  return byCategory[email.category]
}

function MailCenter({ emails, sync, mailbox, readStatus, refresh, customers, projects, products, open }: { emails: MailEmail[]; sync: EmailSync; mailbox: MailboxAccount; readStatus: 'loading' | 'ready' | 'error'; refresh: () => void; customers: Customer[]; projects: Project[]; products: Product[]; open: (email: MailEmail) => void }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<'all' | MailEmail['category'] | 'unlinked'>(() => window.location.hash === '#mail/unlinked' ? 'unlinked' : 'all')
  const today = new Date().toISOString().slice(0, 10)
  // An email address is stronger evidence than an old imported customer_id.
  // This keeps repaired records (for example a corrected contact/company) visible
  // under the current customer card without rewriting historical mail rows.
  const resolvedCustomer = (email: MailEmail) => {
    const addresses = [email.sender, email.receiver].map(value => (value || '').trim().toLowerCase()).filter(Boolean)
    return customers.find(item => addresses.includes((item.email || '').trim().toLowerCase())) || customers.find(item => item.id === email.customer_id)
  }
  const visible = emails.filter(email => {
    const customer = resolvedCustomer(email)
    const project = projects.find(item => item.id === email.project_id || item.customer_id === customer?.id)
    const product = products.find(item => item.id === email.product_id || item.id === project?.product_id)
    const searchable = `${email.sender_name || ''} ${email.sender} ${email.subject} ${email.content_preview || ''} ${customer?.company_name || ''} ${project?.project_name || ''} ${product?.product_code || ''}`.toLowerCase()
    const isSystemNotification = isAliMailSystemNotification(email)
    const typeMatches = category === 'all' || (category === 'unlinked' ? !email.customer_id && !isSystemNotification : email.category === category)
    return typeMatches && searchable.includes(query.toLowerCase())
  })
  const customerEmails = emails.filter(email => email.customer_id && !isAliMailSystemNotification(email)).length
  const unprocessed = emails.filter(email => !isAliMailSystemNotification(email) && ['unread', 'new_lead', 'linked'].includes(email.status)).length
  const attachments = emails.reduce((total, email) => total + email.attachment_count, 0)
  const todayCount = emails.filter(email => email.received_at.slice(0, 10) === today).length
  const filters: [typeof category, string][] = [['all', '全部'], ['customer_inquiry', '客户询盘'], ['technical', '技术讨论'], ['quotation', '报价相关'], ['sample', '样品相关'], ['payment', '付款相关'], ['unlinked', `未关联邮件 ${emails.filter(email => !email.customer_id && !isAliMailSystemNotification(email)).length}`]]
  const selectFilter = (value: typeof category) => { window.history.replaceState(null, '', `${window.location.pathname}${value === 'unlinked' ? '#mail/unlinked' : '#mail'}`); setCategory(value) }
  const syncLabel = !mailbox.configured || !mailbox.is_active || sync.status === 'Not configured' ? '等待邮箱配置' : sync.status === 'Success' ? '同步正常' : sync.status === 'Running' ? '正在同步' : sync.status === 'Error' ? '同步失败' : '等待首次同步'
  if (readStatus !== 'ready') return <section className="page mail-page"><div className="page-heading"><h1>外贸邮件中心</h1>{readStatus === 'error' && <button className="secondary" onClick={refresh}>重新查询</button>}</div><p role={readStatus === 'error' ? 'alert' : 'status'}>{readStatus === 'error' ? '邮件或同步状态读取失败，请重新查询。' : '正在查询邮件和同步状态…'}</p></section>
  return <section className="page mail-page"><div className="page-heading"><div><p className="eyebrow">MAIL CENTER · BUSINESS INBOX</p><h1>外贸邮件中心</h1><p>先用中文判断客户在说什么、你该做什么；原始英文邮件仍完整保留供核对。</p></div><div className="mailbox-status"><span><Users size={15}/>{mailbox.label}{mailbox.email_address ? ` · ${mailbox.email_address}` : ''}</span><div className="sync-indicator"><RefreshCw size={15}/><span>{syncLabel}</span></div><button className="secondary" onClick={refresh}>刷新列表</button></div></div>
    <MailWorkbench emails={emails} customers={customers} projects={projects} products={products} openEmail={open}/>
    <div className="mail-metrics"><Metric label="已加载邮件" value={String(emails.length)} delta="当前账号最近 500 封以内" icon={<Mail/>}/><Metric label="今日邮件" value={String(todayCount)} delta="当天接收" icon={<Mail/>}/><Metric label="待跟进" value={String(unprocessed)} delta="待转为业务动作" icon={<CircleHelp/>}/><Metric label="客户邮件" value={String(customerEmails)} delta="已关联 CRM" icon={<Users/>}/><Metric label="附件" value={String(attachments)} delta="仅统计，不下载" icon={<Paperclip/>}/></div>
    <section className="mail-list-panel"><div className="table-tools mail-tools"><label><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索客户、邮箱、产品、主题或关键词" /></label><span className="mail-sync-time">{sync.last_sync_time ? `上次同步 ${new Date(sync.last_sync_time).toLocaleString('zh-CN')}` : '尚无同步时间'}</span></div><div className="mail-filters">{filters.map(([value, label]) => <button key={value} className={category === value ? 'active' : ''} onClick={() => selectFilter(value)}>{label}</button>)}</div><div className="mail-list">{visible.map(email => {
      const customer = resolvedCustomer(email)
      const project = projects.find(item => item.id === email.project_id || item.customer_id === customer?.id)
       const product = products.find(item => item.id === email.product_id || item.id === project?.product_id)
       const isSystemNotification = isAliMailSystemNotification(email)
       return <button className={`mail-row business${isSystemNotification ? ' system-notification' : ''}`} key={email.id} onClick={() => open(email)}><span className={`mail-unread ${!isSystemNotification && ['unread', 'new_lead'].includes(email.status) ? 'is-unread' : ''}`}/><div className="mail-sender"><b>{colleagueLabel(email.sender) || email.sender_name || email.sender}</b><span>{isSystemNotification ? '系统通知 · 不参与客户匹配' : customer ? `${customer.country} · ${customer.company_name}` : email.is_internal_sender ? '同事转发 · 待识别客户' : '待匹配客户'}</span></div><div className="mail-subject"><b>{email.subject}</b><span>{email.content_preview || '无可用正文预览'}</span></div><div className="mail-business"><b>{isSystemNotification ? '系统通知' : product?.product_code ?? customer?.product_interest ?? '待关联产品'}</b><span>{isSystemNotification ? '不关联业务项目' : project?.project_name ?? '待关联项目'}</span></div><div className="mail-tags"><span className={`mail-status ${email.status}`}>{isSystemNotification ? '系统通知' : mailStatusLabels[email.status]}</span><span className="mail-category">{isSystemNotification ? '不参与匹配' : email.is_internal_sender ? '同事转发' : mailCategoryLabels[email.category]}</span></div><time>{email.received_at.slice(0, 10)}</time>{email.attachment_count > 0 && <Paperclip size={15}/>}</button>
    })}</div>{!visible.length && <div className="mail-empty"><Mail size={26}/><b>{emails.length ? '没有符合筛选条件的邮件' : '还没有同步到邮件'}</b><span>{emails.length ? '更换分类或关键词后再试。' : '完成服务器端 IMAP 配置后，新的客户邮件会自动出现在这里。'}</span></div>}</section>
  </section>
}

function MailDetail({ email, customers, projects, products, close, updateCrm, linkEmail, createCustomer, updateStatus, openCustomer }: { email: MailEmail; customers: Customer[]; projects: Project[]; products: Product[]; close: () => void; updateCrm: (email: MailEmail, payload: { customer_id: string; project_id?: string; product_id?: string; customer_stage: CustomerStage; next_action: string; followup_date: string; notes: string; create_task: boolean; task_date?: string }) => Promise<void>; linkEmail: (email: MailEmail, customer: Customer) => Promise<void>; createCustomer: (email: MailEmail, payload: Omit<Customer, 'id' | 'created_at' | 'last_contact_date'>) => Promise<void>; updateStatus: (email: MailEmail, status: MailEmail['status']) => Promise<void>; openCustomer: (customer: Customer) => void }) {
  const [linking, setLinking] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [crmOpen, setCrmOpen] = useState(false)
  const [crmSaving, setCrmSaving] = useState(false)
  const [crmError, setCrmError] = useState('')
  const [createCustomerOpen, setCreateCustomerOpen] = useState(false)
  const [createCustomerError, setCreateCustomerError] = useState('')
  const [creatingCustomer, setCreatingCustomer] = useState(false)
  const [crmCustomerId, setCrmCustomerId] = useState(email.customer_id || '')
  const [crmProjectId, setCrmProjectId] = useState(email.project_id || '')
  const [crmProductId, setCrmProductId] = useState(email.product_id || '')
  const [query, setQuery] = useState('')
  const [aiCard, setAiCard] = useState<MailAiFactCard | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const customer = customers.find(item => item.id === email.customer_id)
  const project = projects.find(item => item.id === email.project_id || item.customer_id === email.customer_id)
  const product = products.find(item => item.id === email.product_id || item.id === project?.product_id || item.product_code === customer?.product_interest)
  const systemNotification = isAliMailSystemNotification(email)
  const crmCustomer = customers.find(item => item.id === crmCustomerId)
  const crmProjects = projects.filter(item => item.customer_id === crmCustomerId)
  const candidates = customers.filter(item => `${item.company_name} ${item.country} ${item.contact_person} ${item.email}`.toLowerCase().includes(query.toLowerCase()))
  const suggestion = emailCustomerSuggestion(email, customers)
  const crmSuggestion = emailCrmSuggestion(email)
  const openCrmReview = () => {
    const linkedProject = projects.find(item => item.id === email.project_id || item.customer_id === email.customer_id)
    setCrmCustomerId(email.customer_id || '')
    setCrmProjectId(email.project_id || linkedProject?.id || '')
    setCrmProductId(email.product_id || linkedProject?.product_id || '')
    setCrmError('')
    setCrmOpen(true)
  }
  useEffect(() => {
    const linkedProject = projects.find(item => item.id === email.project_id || item.customer_id === email.customer_id)
    setCrmCustomerId(email.customer_id || '')
    setCrmProjectId(email.project_id || linkedProject?.id || '')
    setCrmProductId(email.product_id || linkedProject?.product_id || '')
    setCrmOpen(false)
    setCrmError('')
  }, [email.id, email.customer_id, email.project_id, email.product_id, projects])
  useEffect(() => { if (systemNotification) { setAiCard(null); return } let active = true; void api.emailAiFactCard(email.id).then(card => { if (active) setAiCard(card) }).catch(() => { /* V1.25 may not be installed yet. */ }); return () => { active = false } }, [email.id, systemNotification])
  const generateAiFacts = async () => {
    if (systemNotification || !window.confirm('将把这封邮件正文发送至硅基流动 DeepSeek-V4-Flash，生成中文摘要和待审核事实卡。不会自动写入 CRM。是否继续？')) return
    setAiLoading(true); setAiError('')
    try { setAiCard(await api.generateEmailAiFactCard(email.id)) }
    catch (error) { setAiError(error instanceof Error ? error.message : '生成 AI 中文摘要失败，请稍后重试。') }
    finally { setAiLoading(false) }
  }
  const link = async (target: Customer) => { setLinking(true); try { await linkEmail(email, target); setPickerOpen(false) } finally { setLinking(false) } }
  const saveCrm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    setCrmSaving(true); setCrmError('')
    try {
      await updateCrm(email, { customer_id: values.customer_id, project_id: values.project_id || undefined, product_id: values.product_id || undefined, customer_stage: values.customer_stage as CustomerStage, next_action: values.next_action, followup_date: values.followup_date, notes: values.notes, create_task: values.create_task === 'on', task_date: values.task_date || undefined })
      setCrmOpen(false)
    } catch (error) { setCrmError(error instanceof Error ? error.message : '保存失败，请稍后重试。') } finally { setCrmSaving(false) }
  }
  const saveNewCustomer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setCreatingCustomer(true); setCreateCustomerError('')
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    try {
      await createCustomer(email, { company_name: values.company_name, country: values.country || '待确认', contact_person: values.contact_person || email.sender_name || '待确认', email: values.email, whatsapp: values.whatsapp || '', product_interest: values.product_interest || '', customer_stage: 'New Inquiry', next_followup_date: '', notes: `由邮件中心创建：${email.subject}` })
      setCreateCustomerOpen(false)
    } catch (error) { setCreateCustomerError(error instanceof Error ? error.message : '创建客户失败，请稍后重试。') } finally { setCreatingCustomer(false) }
  }
  const suggestedCompany = email.sender.includes('@') ? email.sender.split('@')[1].split('.')[0] : ''
  return <div className="drawer-layer" onMouseDown={close}><aside className="drawer mail-detail" onMouseDown={event => event.stopPropagation()}><button className="close" onClick={close}><X size={20}/></button><p className="eyebrow">MAIL DETAIL · {systemNotification ? 'SYSTEM NOTICE' : email.is_internal_sender ? 'INTERNAL FORWARD' : mailCategoryLabels[email.category]}</p><h2>{email.subject}</h2><div className="mail-detail-meta"><span>{colleagueLabel(email.sender) || email.sender_name || email.sender}</span><span>{email.sender}</span><time>{new Date(email.received_at).toLocaleString('zh-CN')}</time></div>{systemNotification && <div className="mail-forward-note"><ShieldCheck size={14}/><span>这是阿里邮箱系统通知，不是客户邮件：不会参与客户匹配、产品/项目关联、CRM 更新或 AI 摘要。</span></div>}{email.is_internal_sender && <div className="mail-forward-note"><Users size={14}/><span>此邮件来自内部同事转发，不会被当作客户邮箱自动关联。请在“更新 CRM”中选择真正的海外客户。</span></div>}{suggestion && <div className="mail-suggestion"><Brain size={16}/><div><b>智能处理建议 · {suggestion.confidence}置信度</b><span>建议关联到 {suggestion.customer.company_name}：{suggestion.reason}</span></div><button disabled={linking} onClick={() => void link(suggestion.customer)}>{linking ? '关联中…' : '采纳关联'}</button></div>}<div className="mail-content">{email.content_text || email.content_preview || '邮件正文不可用。'}</div>{email.attachment_count > 0 && <div className="mail-attachments"><Paperclip size={15}/>{email.attachment_count} 个附件（当前只记录数量，不下载或修改附件）</div>}
    {!systemNotification && <MailFactCard email={email} customer={customer} project={project} product={product} onReview={openCrmReview} aiCard={aiCard} aiGenerating={aiLoading} aiError={aiError} onGenerate={() => void generateAiFacts()}/>} {systemNotification ? <DetailSection title="系统通知"><p className="detail-empty">此邮件仅保留在收件箱供查阅，不会形成客户、项目、产品、跟进或承诺记录。</p></DetailSection> : <DetailSection title="已绑定的业务"><div className="mail-link-card mail-business-brief"><span>客户</span><b>{customer ? customerIdentity(customer).label : '尚未匹配'}</b><span>项目 / 产品</span><b>{[project?.project_name, product?.product_code ?? customer?.product_interest].filter(Boolean).join(' · ') || '待确认'}</b><span>当前进度</span><b>{customer ? stageLabels[customer.customer_stage] : '尚未绑定客户'}</b><span>下一步</span><b>{customer?.next_action?.[0] ?? '请先核对邮件事实'}</b></div>{customer ? <button className="mail-open-customer" onClick={() => { close(); openCustomer(customer) }}>查看客户详情 <ChevronRight size={15}/></button> : <button className="mail-open-customer" onClick={() => setPickerOpen(true)}>确认对应客户 <ChevronRight size={15}/></button>}</DetailSection>}
    {pickerOpen && <section className="mail-link-picker"><div><b>关联客户</b><button className="close" onClick={() => setPickerOpen(false)}><X size={16}/></button></div><label><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索公司、联系人或邮箱" /></label><div className="mail-customer-options">{candidates.map(item => <button key={item.id} disabled={linking} onClick={() => void link(item)}><span>{item.company_name}</span><small>{item.country} · {item.contact_person}</small><ChevronRight size={15}/></button>)}</div></section>}
    {createCustomerOpen && <section className="mail-crm-editor"><div className="mail-crm-editor-head"><div><b>从此邮件创建客户</b><span>客户会归入当前登录账号，并自动关联这封邮件。</span></div><button className="close" type="button" onClick={() => setCreateCustomerOpen(false)}><X size={16}/></button></div><form onSubmit={saveNewCustomer}><div className="form-grid"><Field label="公司名称 *" name="company_name" required defaultValue={suggestedCompany}/><Field label="国家 / 地区" name="country" defaultValue="待确认"/><Field label="联系人" name="contact_person" defaultValue={email.sender_name || ''}/><Field label="客户邮箱 *" name="email" type="email" required defaultValue={email.sender}/><Field label="WhatsApp" name="whatsapp"/><Field label="关注产品" name="product_interest"/></div>{createCustomerError && <div className="login-error">{createCustomerError}</div>}<div className="form-actions"><button type="button" onClick={() => setCreateCustomerOpen(false)}>取消</button><button className="primary" disabled={creatingCustomer}>{creatingCustomer ? '正在创建…' : '创建并关联邮件'}</button></div></form></section>}
    {crmOpen && <section className="mail-crm-editor"><div className="mail-crm-editor-head"><div><b>确认更新客户进度</b><span>只保存你能在邮件或真实沟通中核对到的内容。</span></div><button className="close" type="button" onClick={() => setCrmOpen(false)}><X size={16}/></button></div><div className="mail-crm-safety"><ShieldCheck size={15}/><span>不会自动标记客户已确认、已付款或已发送；本邮件会作为本次记录的证据。</span></div><form onSubmit={saveCrm}><div className="form-grid">{crmCustomer ? <><input type="hidden" name="customer_id" value={crmCustomerId}/><input type="hidden" name="project_id" value={crmProjectId}/><input type="hidden" name="product_id" value={crmProductId}/><div className="mail-crm-bound wide"><small>本次将更新</small><b>{crmCustomer.company_name}</b><span>{[projects.find(item => item.id === crmProjectId)?.project_name, products.find(item => item.id === crmProductId)?.product_code].filter(Boolean).join(' · ') || '项目或产品待确认'}</span></div></> : <><label>客户 *<select name="customer_id" value={crmCustomerId} required onChange={event => { const id = event.target.value; const firstProject = projects.find(item => item.customer_id === id); setCrmCustomerId(id); setCrmProjectId(firstProject?.id || ''); setCrmProductId(firstProject?.product_id || '') }}><option value="">选择客户</option>{customers.map(item => <option key={item.id} value={item.id}>{item.company_name} · {item.contact_person}</option>)}</select></label><label>项目<select name="project_id" value={crmProjectId} onChange={event => { const id = event.target.value; const selectedProject = projects.find(item => item.id === id); setCrmProjectId(id); if (selectedProject?.product_id) setCrmProductId(selectedProject.product_id) }}><option value="">暂不关联项目</option>{crmProjects.map(item => <option key={item.id} value={item.id}>{item.project_name}</option>)}</select></label><label>产品<select name="product_id" value={crmProductId} onChange={event => setCrmProductId(event.target.value)}><option value="">暂不关联产品</option>{products.map(item => <option key={item.id} value={item.id}>{item.product_code} · {item.product_name}</option>)}</select></label></>}<label>当前阶段 *<select key={`stage-${crmCustomerId}`} name="customer_stage" defaultValue={crmCustomer?.customer_stage || customer?.customer_stage || crmSuggestion.stage}>{Object.entries(stageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><Field key={`action-${crmCustomerId}`} label="下一步行动 *" name="next_action" required defaultValue={crmCustomer?.next_action?.[0] || customer?.next_action?.[0] || crmSuggestion.action}/><label>跟进日期 *<input key={`date-${crmCustomerId}`} name="followup_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required/></label><label className="wide">本次核对结论 *<textarea name="notes" required defaultValue={`邮件：${email.subject}\n已人工核对：`} placeholder="例如：客户需先确认样品数量；我方等待内部技术评估结果。不要填未证实的信息。"/></label><label className="mail-task-check wide"><input type="checkbox" name="create_task"/><span>同时生成每日任务</span><input type="date" name="task_date" defaultValue={new Date().toISOString().slice(0, 10)} aria-label="任务日期"/></label></div>{crmError && <div className="login-error">{crmError}</div>}<div className="form-actions"><button type="button" onClick={() => setCrmOpen(false)}>取消</button><button className="primary" disabled={crmSaving}>{crmSaving ? '正在保存…' : '确认写入 CRM'}</button></div></form></section>}
    <div className="mail-detail-actions">{systemNotification ? <button disabled={email.status === 'completed'} onClick={() => void updateStatus(email, 'completed')}>{email.status === 'completed' ? '已处理' : '标记已处理'}</button> : <>{!customer && <><button onClick={() => setPickerOpen(true)}>确认对应客户</button>{!email.is_internal_sender && <button className="primary" onClick={() => setCreateCustomerOpen(true)}>创建客户并关联</button>}</>}{!crmOpen && <button className={customer ? 'primary' : ''} onClick={openCrmReview}>{customer ? '更新客户进度' : '关联后更新进度'}</button>}<button disabled={email.status === 'completed'} onClick={() => void updateStatus(email, 'completed')}>{email.status === 'completed' ? '已处理' : '标记已处理'}</button></>}</div></aside></div>
}

function CustomerDrawer({customer,row,refreshFollowups,unansweredCount,projects,quotes,followups,products,emails,tasks,timelineEvents,suppliers,supplierLinks,close,addFollowup,scheduleFollowup,allowProgress,addQuote,updateStage,editCustomer,openEmail}:{customer:Customer;row?:import("./followupModel").ReminderRow;refreshFollowups:()=>Promise<void>;unansweredCount?:number;projects:Project[];quotes:Quote[];followups:Followup[];products:Product[];emails:MailEmail[];tasks:Task[];timelineEvents:TimelineEvent[];suppliers:Supplier[];supplierLinks:SupplierProjectLink[];close:()=>void;addFollowup:()=>void;scheduleFollowup:()=>void;allowProgress:boolean;addQuote:()=>void;updateStage:(customer:Customer,stage:CustomerStage)=>Promise<void>;editCustomer:()=>void;openEmail:(email:MailEmail)=>void}) {
  const [stageNotice,setStageNotice]=useState('');const [stageBusy,setStageBusy]=useState(false)
  const notes = followups.filter(f=>f.customer_id===customer.id).sort((a,b)=>b.date.localeCompare(a.date))
  const project = projects.find(item => item.customer_id === customer.id)
  const customerQuotes = quotes.filter(quote => quote.customer_id === customer.id)
  const product = products.find(item => item.id === project?.product_id || item.product_code === project?.product_code || item.product_code === customer.product_interest)
  const timeline = customer.timeline ?? notes.map(note => ({ date: note.date, title: note.content, detail: `Next: ${note.next_action}` }))
  const customerEmails = emails.filter(email => email.customer_id === customer.id).sort((a,b)=>b.received_at.localeCompare(a.received_at))
  const customerTasks = tasks.filter(task => task.customer_id === customer.id).sort((a, b) => b.task_date.localeCompare(a.task_date)).slice(0, 5)
  const customerSupplyLinks = supplierLinks.filter(link => link.customer_id === customer.id)
  const recentCommunication = [...customerEmails.map(email => ({ date: email.received_at.slice(0, 10), title: `${email.sender_name || '客户'}：${email.subject}`, detail: email.content_preview || '邮件沟通' })), ...customerQuotes.map(quote => ({ date: quote.created_at || customer.last_contact_date, title: `报价：${quote.currency} ${quote.amount?.toLocaleString() || '待定'} · ${quote.status}`, detail: `${quote.quantity} · ${quote.trade_term || '贸易条款待确认'}` })), ...timelineEvents.filter(event => event.customer_id === customer.id && event.source === 'ai_import').map(event => ({ date: event.event_date, title: event.title, detail: 'AI 导入确认记录' })), ...(customer.sample_status ? [{ date: customer.last_contact_date, title: `样品状态：${customer.sample_status}`, detail: customer.status_label || '等待客户反馈' }] : [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
  const list = (items?: string[]) => items?.length ? <ul className="detail-list">{items.map(item => <li key={item}>{item}</li>)}</ul> : <p className="detail-empty">暂无补充信息</p>
  return <article className="customer-workspace customer-detail-page"><button className="customer-back" onClick={close}>← 返回客户视图</button>
    <h1>{customerIdentity(customer).name}</h1><p className="customer-muted">{customerIdentity(customer).country} · {customerIdentity(customer).product}</p><CustomerContact customer={customer}/><MemorySummary customer={customer} projects={projects} products={products} followups={followups} row={row}/>
    <div className="drawer-head intelligence-head"><div className="company-avatar large">{countryFlags[customer.country] ?? customer.company_name[0]}</div><div><p>{customer.country} · {customer.contact_person}</p><div className="drawer-badges"><Stage stage={customer.customer_stage}/><ValueStars value={customer.customer_value}/></div></div></div><CustomerTags tags={customer.customer_tags}/>{!!unansweredCount && <p className="status-pill attention">有未回复来信 · {unansweredCount} 封</p>}{stageNotice&&<p role="status">{stageNotice}</p>}
    <div className="drawer-actions"><button className="primary" onClick={editCustomer}>编辑客户</button><button onClick={addFollowup} disabled={!allowProgress}>更新进度</button><button onClick={scheduleFollowup} disabled={!allowProgress}>编辑跟进安排</button><button onClick={addQuote}>创建报价</button><button onClick={()=>{close();window.location.hash="work/mail"}}>去邮件中心关联邮件</button><button disabled={!customerEmails.length} title={customerEmails.length?"打开最近的关联邮件":"该客户尚无关联邮件"} onClick={() => customerEmails[0] && openEmail(customerEmails[0])}>查看邮件</button></div>
    <DetailSection title="跟进记录" tab="timeline"><div className="followup-record-list">{notes.map(row => <article key={row.id}><time>{row.date}</time><p>{row.content}</p>{row.next_action && <p>下一步 {row.next_action}</p>}<RecordArchiveButton label="归档跟进" subject={`${customer.company_name} · ${row.date}`} save={reason => api.archiveFollowup(row.id, {archived:true,reason})} refresh={refreshFollowups}/></article>)}</div><ArchivedFollowups customerId={customer.id} refresh={refreshFollowups}/></DetailSection>
    <DetailSection title="往来邮件" tab="emails"><CustomerMailHistory customerId={customer.id} openEmail={async id=>{const email=await api.email(id);close();openEmail(email)}}/></DetailSection>
    <DetailSection title="报价记录" tab="quotes">{customerQuotes.length ? <div className="quote-list">{customerQuotes.map(quote => <div className="quote-row" key={quote.id}><div><b>{quote.product_code ?? customer.product_interest}</b><span>{quote.quantity} · {quote.trade_term}</span></div><div><b>{quote.amount ? `${quote.currency} ${quote.amount.toLocaleString()}` : 'Amount pending'}</b><span>{quote.status}</span></div></div>)}</div> : customer.quotation ? <div className="quotation-box">{customer.quotation.map(item => <span key={item}>{item}</span>)}</div> : <p className="detail-empty">当前没有正式报价记录。</p>}</DetailSection>
    <DetailSection title="样品进度" tab="overview"><div className="sample-box"><Package size={16}/><span>{customer.sample_status ?? customer.status_label ?? '等待样品安排'}</span></div>{customer.current_progress && <div className="progress-detail"><span>当前进度</span>{list(customer.current_progress)}</div>}</DetailSection>
    <DetailSection title="客户概况" tab="overview"><div className="memory-card"><div><Brain size={16}/><span>客户是谁</span><b>{customer.customer_summary}</b></div><div><span>为什么联系</span><b>{customer.customer_background}</b></div><div><span>当前需求</span><b>{customer.customer_need}</b></div><div className="memory-notes"><span>注意事项</span><b>{customer.important_notes}</b></div></div></DetailSection>
    <DetailSection title="联系资料" tab="overview"><div className="contact-grid"><span>联系人<b>{customer.contact_person}</b></span><span>国家 / 地区<b>{customer.country}</b></span><span>邮箱<b>{customer.email}</b></span><span>行业<b>{customer.industry}</b></span><span>应用<b>{customer.application ?? '待确认'}</b></span><span>WhatsApp<b>{customer.whatsapp}</b></span></div></DetailSection>
    <DetailSection title="关联项目" tab="projects"><div className="project-summary"><span>项目名称</span><b>{project?.project_name ?? customer.product_interest}</b><span>产品</span><b>{project?.product_code ?? customer.product_interest}</b><span>应用</span><b>{project?.application ?? customer.application ?? '应用待确认'}</b><span>项目阶段</span><b>{stageLabels[project?.stage ?? customer.customer_stage]}</b>{customer.monthly_consumption && <><span>月度用量</span><b>{customer.monthly_consumption}</b></>}</div>{customer.project_background && list(customer.project_background)}{customer.requirements && <div className="requirement-box"><span>关键需求</span>{list(customer.requirements)}</div>}</DetailSection>
    <DetailSection title="Pipeline" tab="projects"><CustomerPipeline stage={project?.stage ?? customer.customer_stage}/></DetailSection>
    <DetailSection title="供应链协同" tab="projects">{customerSupplyLinks.length ? <div className="supply-link-list">{customerSupplyLinks.map(link => { const supplier = suppliers.find(item => item.id === link.supplier_id); return <div className="supplier-detail-row" key={link.id}><b>{supplier?.company_name || '供应商待确认'} · {link.match_status}</b><span>{link.reference_product || '参考型号待确认'} · {link.quote_status || '报价待确认'} · {link.sample_status || '样品待确认'}</span><small>{link.current_risk || link.next_action || '等待供应商资料或技术评估'}</small></div> })}</div> : <p className="detail-empty">尚未关联国内供应商。请在供应商中心将此客户项目与候选供应商关联。</p>}</DetailSection>
    <DetailSection title="关注产品" tab="projects"><div className="product-detail"><span>{product?.product_code ?? customer.product_interest}</span><b>{product?.product_name ?? customer.application ?? '应用待确认'}</b></div><div className="document-tags"><span>TDS</span><span>COA</span><span>Product Images</span></div></DetailSection>
    <DetailSection title="其他历史沟通" tab="timeline"><div className="communication-timeline">{recentCommunication.length ? recentCommunication.map(item => <div className="communication-item" key={`${item.date}-${item.title}`}><time>{item.date}</time><div><b>{item.title}</b>{item.detail && <span>{item.detail}</span>}</div></div>) : <p className="detail-empty">尚未添加沟通记录。</p>}</div></DetailSection>
    <DetailSection title="工作记录" tab="timeline">{customerTasks.length ? <div className="communication-timeline">{customerTasks.map(task => <div className="communication-item" key={task.id}><time>{task.task_date}</time><div><b>{task.status === 'Completed' ? '✓ 已完成：' : '待完成：'}{task.title}</b><span>{task.category} · {task.start_time ? timeLabel(task.start_time) : '全天'}</span></div></div>)}</div> : <p className="detail-empty">尚未为该客户安排工作任务。</p>}</DetailSection>
    <div className="stage-editor"><label htmlFor="customer-stage">更新客户阶段（选择后立即保存）</label><select id="customer-stage" value={customer.customer_stage} disabled={stageBusy} onChange={async event => {setStageBusy(true);setStageNotice("正在保存阶段…");try{await updateStage(customer,event.target.value as CustomerStage);setStageNotice("客户阶段已保存")}catch(e){setStageNotice(e instanceof Error?e.message:"阶段保存失败")}finally{setStageBusy(false)}}}>{Object.entries(stageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div><LazyArchive view="detail" customer={customer} customers={[customer]}/></article>
}
function CustomerPipeline({ stage }: { stage: CustomerStage }) {
  const steps = ['Inquiry', 'Technical Discussion', 'Quotation', 'Sample', 'Testing', 'Negotiation', 'Won']
  const stageIndex = stage.includes('Technical') ? (stage === 'Technical Discussion' ? 1 : 4) : stage.includes('Sample') ? 3 : stage === 'Quotation' || stage === 'Quoted' ? 2 : stage === 'Negotiation' ? 5 : stage === 'Won' ? 6 : 0
  return <div className="customer-pipeline">{steps.map((step, index) => <div key={step} className={index === stageIndex ? 'current' : index < stageIndex ? 'done' : ''}><i/><span>{step}</span></div>)}</div>
}
function DetailSection({ title, children, tab = 'overview' }: { title: string; children: ReactNode; tab?: 'overview' | 'emails' | 'projects' | 'quotes' | 'timeline' }) { return <section className={`detail-section${tab ? ` detail-tab-${tab}` : ''}`}><h3>{title}</h3>{children}</section> }
function CustomerForm({close,submit}:{close:()=>void;submit:(f:HTMLFormElement)=>Promise<void>}) { return <Modal title="新建客户" close={close}><form onSubmit={async e=>{e.preventDefault();try { await submit(e.currentTarget) } catch (error) { alert(error instanceof Error ? error.message : '创建失败，请稍后重试。') }}}><div className="form-grid"><Field label="公司名称 *" name="company_name" required/><Field label="国家/地区 *" name="country" required/><Field label="联系人 *" name="contact_person" required/><Field label="邮箱（可留空）" name="email" type="email"/><Field label="WhatsApp" name="whatsapp"/><Field label="产品兴趣" name="product_interest"/><Field label="下次跟进" name="next_followup_date" type="date"/><label className="wide">备注<textarea name="notes" placeholder="记录客户背景、需求或特别事项"/></label></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary">创建客户</button></div></form></Modal> }
function CustomerEditForm({ customer, products, projects, close, submit }: { customer: Customer; products: Product[]; projects: Project[]; close: () => void; submit: (form: HTMLFormElement) => Promise<void> }) {
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const primaryProject = projects[0]
  const [productSelection,setProductSelection]=useState<string|null>(null)
  const storedProduct = savedPrimaryProduct(customer.customer_tags)
  const productId = storedProduct === 'none' ? '' : storedProduct || products.find(product => product.product_code === customer.product_interest)?.id || primaryProject?.product_id || ''
  return <Modal title={customer.id ? `编辑客户 · ${customer.company_name}` : "新建客户"} close={close}><form onSubmit={async event => { event.preventDefault(); if(saving)return; const form=event.currentTarget; setSaving(true); setSaveError(''); try { await submit(form) } catch (error) { setSaveError(error instanceof Error ? error.message : '保存失败，请稍后重试。') } finally {setSaving(false)} }}>{saveError && <p role="alert" className="login-error">{saveError}</p>}<div className="form-grid">
    <Field label="公司名称 *" name="company_name" required defaultValue={customer.company_name}/><Field label="国家/地区 *" name="country" required defaultValue={customer.country}/><Field label="联系人 *" name="contact_person" required defaultValue={customer.contact_person}/><Field label="邮箱（可留空）" name="email" type="email" defaultValue={customer.email}/><Field label="WhatsApp" name="whatsapp" defaultValue={customer.whatsapp === '—' ? '' : customer.whatsapp}/><Field label="网站" name="website" defaultValue={customer.website || ''}/><Field label="微信 / 其他联系方式" name="wechat" defaultValue={customer.wechat || ''}/><Field label="所属行业" name="industry" defaultValue={customer.industry === '待确认行业' ? '' : customer.industry || ''}/>
    <label>优先级<select name="priority" defaultValue={customer.priority || 'MEDIUM'}><option value="HIGH">高</option><option value="MEDIUM HIGH">中高</option><option value="MEDIUM">中</option></select></label><label>客户价值（1–5）<select name="customer_value" defaultValue={String(customer.customer_value || 3)}>{[1,2,3,4,5].map(value => <option key={value} value={value}>{'★'.repeat(value)} {value}</option>)}</select></label><label>当前阶段<select name="customer_stage" defaultValue={customer.customer_stage}>{Object.entries(stageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>下次跟进日期<input name="next_followup_date" type="text" placeholder="YYYY-MM-DD，可留空" pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}" defaultValue={customer.next_followup_date === '—' ? '' : customer.next_followup_date}/></label>
    <label>主要产品<select name="product_id" value={productSelection ?? productId} onChange={event=>setProductSelection(event.target.value)}><option value="">暂不关联产品</option>{productId&&!products.some(product=>product.id===productId)&&<option value={productId}>已保存关联（产品资料暂不可用）</option>}{products.map(product => <option key={product.id} value={product.id}>{product.product_code} · {product.product_name}</option>)}</select></label><Field label="关注产品（可自由填写，优先采用此处内容）" name="product_interest" defaultValue={customer.product_interest === '—' ? '' : customer.product_interest}/><Field label="应用 / 需求场景" name="application" defaultValue={customer.application || ''}/><Field label="状态摘要" name="status_label" defaultValue={customer.status_label || ''}/>
    <label>关联项目<select name="project_id" defaultValue=""><option value="">暂不修改项目</option>{projects.map(project => <option key={project.id} value={project.id}>{project.project_name}</option>)}</select></label><Field label="项目名称" name="project_name" defaultValue={primaryProject?.project_name || ''}/><label className="wide">项目备注<textarea name="project_notes" defaultValue={primaryProject?.notes || ''} placeholder="所选项目的内部备注；没有选择项目时不会保存"/></label>
    <label className="wide">客户画像<textarea name="customer_summary" defaultValue={customer.customer_summary === '待补充客户画像。' ? '' : customer.customer_summary || ''} placeholder="客户是谁、公司定位和业务概况"/></label><label className="wide">客户背景<textarea name="customer_background" defaultValue={customer.customer_background === '待补充客户背景。' ? '' : customer.customer_background || ''} placeholder="联系背景、合作机会或历史"/></label><label className="wide">当前需求<textarea name="customer_need" defaultValue={customer.customer_need === '待确认客户需求。' ? '' : customer.customer_need || ''} placeholder="产品、性能、数量、应用等需求"/></label><label>我方主联系邮箱<select name="contact_mailbox" defaultValue={primaryContactMailbox(customer)||''}><option value="">待核实</option>{workMailboxes.map(email=><option key={email}>{email}</option>)}</select></label><label className="wide">客户标签（用逗号分隔）<input name="customer_tags" defaultValue={(customer.customer_tags || []).filter(t=>!internalCustomerTag(t)).join(', ')} placeholder="例如：高潜力, 样品阶段, 食品包装"/></label><label className="wide">重要注意事项<textarea name="important_notes" defaultValue={customer.important_notes === '暂无特别注意事项。' ? '' : customer.important_notes || ''} placeholder="报价限制、风险、沟通偏好等"/></label><label className="wide">内部备注<textarea name="notes" defaultValue={customer.notes === '暂无备注' ? '' : customer.notes || ''} placeholder="仅供工作站内部查看"/></label>
  </div><div className="form-actions"><button type="button" onClick={close}>取消</button>{customer.id&&<button type="button" disabled={saving} onClick={async()=>{if(!confirm("将此客户归档？客户会从活跃列表移出，沟通、邮件、报价和项目保留，可在已归档客户中恢复。"))return;setSaving(true);setSaveError('');try{await api.archiveCustomer(customer.id,true);window.location.reload()}catch(e){setSaveError(e instanceof Error?e.message:'归档失败');setSaving(false)}}}>归档客户</button>}<button className="primary" disabled={saving}>{saving ? '正在保存…' : '保存客户资料'}</button></div></form></Modal>
}
function SupplierForm({ close, submit }: { close: () => void; submit: (supplier: Omit<Supplier, 'id' | 'created_at'>) => Promise<void> }) { return <Modal title="新增供应商" close={close}><form onSubmit={event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; void submit({ company_name: values.company_name, english_name: values.english_name || null, country: values.country || 'China', province: values.province || null, city: values.city || null, address: values.address || null, website: values.website || null, supplier_type: values.supplier_type as Supplier['supplier_type'], export_status: values.export_status as Supplier['export_status'], main_phone: values.main_phone || null, main_email: values.main_email || null, wechat: values.wechat || null, product_keywords: values.product_keywords.split(/[,，]/).map(value => value.trim()).filter(Boolean), product_categories: values.product_categories.split(/[,，]/).map(value => value.trim()).filter(Boolean), supplier_tags: values.supplier_tags.split(/[,，]/).map(value => value.trim()).filter(Boolean), current_status: values.current_status as Supplier['current_status'], last_contact_date: null, next_action: values.next_action || null, next_followup_date: values.next_followup_date || null, notes: values.notes || null, risk_notes: values.risk_notes || null }) }}><div className="form-grid"><Field label="公司名称 *" name="company_name" required/><Field label="英文名" name="english_name"/><Field label="国家" name="country" defaultValue="China"/><Field label="省份 / 地区" name="province"/><Field label="城市" name="city"/><label>公司类型<select name="supplier_type" defaultValue="待确认"><option>待确认</option><option>工厂</option><option>贸易商</option></select></label><label>出口能力<select name="export_status" defaultValue="待确认"><option>待确认</option><option>可出口</option><option>不可出口</option></select></label><Field label="销售电话 / 总机" name="main_phone"/><Field label="邮箱" name="main_email" type="email"/><Field label="微信" name="wechat"/><Field label="官网" name="website"/><Field label="产品关键词（逗号分隔）" name="product_keywords"/><Field label="产品分类（逗号分隔）" name="product_categories"/><Field label="供应商标签（逗号分隔）" name="supplier_tags"/><label>当前状态<select name="current_status" defaultValue="待联系">{['待联系','已询价','等 TDS','等报价','等样品','技术评估','已合作','暂停','淘汰'].map(value => <option key={value}>{value}</option>)}</select></label><label>下次跟进日期<input name="next_followup_date" type="date"/></label><label className="wide">地址<textarea name="address"/></label><label className="wide">下一步<textarea name="next_action"/></label><label className="wide">风险备注<textarea name="risk_notes" placeholder="没有供应商正式资料时，保持待确认；不要对客户承诺替代。"/></label><label className="wide">内部备注<textarea name="notes"/></label></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary">保存供应商</button></div></form></Modal> }
function SupplierLinkForm({ suppliers, customers, projects, close, submit }: { suppliers: Supplier[]; customers: Customer[]; projects: Project[]; close: () => void; submit: (payload: Omit<SupplierProjectLink, 'id' | 'created_at'>) => Promise<void> }) { const [customerId, setCustomerId] = useState(customers[0]?.id || ''); const linkedProjects = projects.filter(project => project.customer_id === customerId); return <Modal title="关联供应商与客户项目" close={close}><form onSubmit={event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; void submit({ customer_id: values.customer_id, project_id: values.project_id, supplier_id: values.supplier_id, supplier_product_id: null, customer_need: values.customer_need || null, reference_product: values.reference_product || null, match_status: values.match_status as SupplierProjectLink['match_status'], technical_match_notes: values.technical_match_notes || null, quote_status: values.quote_status || null, sample_status: values.sample_status || null, current_risk: values.current_risk || null, next_action: values.next_action || null, next_followup_date: values.next_followup_date || null }) }}><div className="form-grid"><label>海外客户 *<select name="customer_id" value={customerId} onChange={event => setCustomerId(event.target.value)}>{customers.map(customer => <option key={customer.id} value={customer.id}>{customer.company_name}</option>)}</select></label><label>客户项目 *<select name="project_id" required>{linkedProjects.map(project => <option key={project.id} value={project.id}>{project.project_name}</option>)}</select></label><label>国内供应商 *<select name="supplier_id">{suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.company_name}</option>)}</select></label><label>匹配状态<select name="match_status" defaultValue="待询价">{['待询价','等资料','技术评估','已推荐','已送样','测试中','已成交','未匹配'].map(value => <option key={value}>{value}</option>)}</select></label><Field label="客户参考产品 / 竞品" name="reference_product"/><Field label="下次跟进日期" name="next_followup_date" type="date"/><label className="wide">客户需求<textarea name="customer_need"/></label><label className="wide">技术匹配说明<textarea name="technical_match_notes"/></label><label className="wide">报价 / 样品情况<textarea name="quote_status" placeholder="报价情况；可补充样品情况"/></label><label className="wide">当前风险<textarea name="current_risk"/></label><label className="wide">下一步<textarea name="next_action"/></label></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary">保存协同关联</button></div></form></Modal> }
function SupplierRfqForm({ suppliers, customers, projects, close, submit }: { suppliers: Supplier[]; customers: Customer[]; projects: Project[]; close: () => void; submit: (payload: Omit<SupplierRfq, 'id' | 'rfq_number' | 'created_date' | 'created_at'>) => Promise<void> }) { const [customerId, setCustomerId] = useState(customers[0]?.id || ''); const linkedProjects = projects.filter(project => project.customer_id === customerId); return <Modal title="创建供应商询价（RFQ）" close={close}><form onSubmit={event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; void submit({ customer_id: values.customer_id, project_id: values.project_id, supplier_id: values.supplier_id, supplier_product_id: null, demand_product: values.demand_product, reference_product: values.reference_product || null, end_application: values.end_application || null, technical_requirements: values.technical_requirements || null, sample_quantity: values.sample_quantity || null, expected_monthly_usage: values.expected_monthly_usage || null, expected_annual_usage: values.expected_annual_usage || null, destination_country: values.destination_country || null, requested_materials: values.requested_materials.split(/[,，]/).map(value => value.trim()).filter(Boolean), status: values.status as SupplierRfq['status'], sent_date: values.sent_date || null, next_followup_date: values.next_followup_date || null, reply_content: null }) }}><div className="form-grid"><label>海外客户 *<select name="customer_id" value={customerId} onChange={event => setCustomerId(event.target.value)}>{customers.map(customer => <option key={customer.id} value={customer.id}>{customer.company_name}</option>)}</select></label><label>客户项目 *<select name="project_id" required>{linkedProjects.map(project => <option key={project.id} value={project.id}>{project.project_name}</option>)}</select></label><label>供应商 *<select name="supplier_id">{suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.company_name}</option>)}</select></label><label>状态<select name="status" defaultValue="草稿"><option>草稿</option><option>已发送</option><option>供应商已回复</option><option>技术评估</option><option>关闭</option></select></label><Field label="需求产品 *" name="demand_product" required/><Field label="参考产品 / 对标型号" name="reference_product"/><Field label="终端应用" name="end_application"/><Field label="预计试样量" name="sample_quantity"/><Field label="预计月用量" name="expected_monthly_usage"/><Field label="预计年用量" name="expected_annual_usage"/><Field label="目的地 / 出口国家" name="destination_country"/><Field label="发送日期" name="sent_date" type="date"/><Field label="下次跟进日期" name="next_followup_date" type="date"/><label className="wide">技术要求<textarea name="technical_requirements"/></label><label className="wide">需要供应商回复的资料（逗号分隔）<textarea name="requested_materials" defaultValue="TDS, SDS, COA, 报价, MOQ, 样品, 交期, 包装, 出口能力"/></label></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary">创建 RFQ</button></div></form></Modal> }
function ProductCustomerLinkModal({ product, customers, relations, close, submit }: { product: Product; customers: Customer[]; relations: ProductCustomerRelation[]; close: () => void; submit: (customer: Customer) => Promise<void> }) { const [query, setQuery] = useState(''); const [saving, setSaving] = useState(''); const linkedIds = new Set(relations.filter(relation => relation.product_id === product.id).map(relation => relation.customer_id)); const available = customers.filter(customer => !linkedIds.has(customer.id) && `${customer.company_name} ${customer.country} ${customer.contact_person}`.toLowerCase().includes(query.toLowerCase())); return <Modal title={`关联客户 · ${product.product_code}`} close={close}><div className="relationship-modal-copy">选择一个客户，即可将 <b>{product.product_name}</b> 加入该客户的产品关系；不会改动原有项目或产品兴趣。</div><label className="relationship-search"><Search size={16}/><input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索公司、国家或联系人" /></label><div className="relationship-picker">{available.map(customer => <button type="button" key={customer.id} disabled={Boolean(saving)} onClick={async () => { setSaving(customer.id); try { await submit(customer) } catch (error) { alert(error instanceof Error ? error.message : '关联失败，请稍后重试。'); setSaving('') } }}><span>{countryFlags[customer.country] ?? '🌍'}</span><div><b>{customerIdentity(customer).label}</b><small>{customer.country} · {customer.contact_person}</small></div><Plus size={15}/></button>)}{!available.length && <p className="detail-empty">没有可关联的客户。</p>}</div><div className="form-actions"><button type="button" onClick={close}>取消</button></div></Modal> }
type ProductHistoryItem = { id: string; date: string; source: string; title: string; detail?: string; customer?: string }
function ProductHistory({ product, archived, customers, relations, projects, followups, emails, tasks, timelineEvents, close }: { product: Product; archived: ArchivedProduct[]; customers: Customer[]; relations: ProductCustomerRelation[]; projects: Project[]; followups: Followup[]; emails: MailEmail[]; tasks: Task[]; timelineEvents: TimelineEvent[]; close: () => void }) {
  const matches = (id?: string | null) => Boolean(id && resolveProductId(id, archived) === product.id)
  const codes = new Set([product.product_code, ...archived.filter(row => matches(row.id)).map(row => row.product_code)])
  const relatedRelations = relations.filter(relation => matches(relation.product_id))
  const customerIds = new Set(relatedRelations.map(relation => relation.customer_id))
  const linkedCustomers = customers.filter(customer => customerIds.has(customer.id))
  const customerName = (id?: string | null) => customers.find(customer => customer.id === id)?.company_name
  const projectRows = projects.filter(project => matches(project.product_id) || codes.has(project.product_code || ''))
  const projectIds = new Set(projectRows.map(project => project.id))
  const rawHistory = [
    ...relatedRelations.map(relation => ({ id: `relation-${relation.id}`, date: relation.created_at?.slice(0, 10), source: '客户关联', title: `关联客户 · ${customerName(relation.customer_id) || '已关联客户'}`, detail: '产品-客户关系已创建', customer: customerName(relation.customer_id) })),
    ...projectRows.map(project => ({ id: `project-${project.id}`, date: project.created_at?.slice(0, 10), source: '项目', title: project.project_name, detail: [project.stage, project.application].filter(Boolean).join(' · '), customer: customerName(project.customer_id) })),
    ...followups.filter(followup => customerIds.has(followup.customer_id)).map(followup => ({ id: `followup-${followup.id}`, date: followup.date, source: '客户跟进', title: followup.content, detail: followup.next_action ? `下一步：${followup.next_action}` : undefined, customer: customerName(followup.customer_id) })),
    ...emails.filter(email => matches(email.product_id) || Boolean(email.project_id && projectIds.has(email.project_id))).map(email => ({ id: `email-${email.id}`, date: email.received_at?.slice(0, 10), source: '邮件', title: email.subject || '邮件沟通', detail: email.content_preview, customer: customerName(email.customer_id) })),
    ...tasks.filter(task => matches(task.product_id) || Boolean(task.project_id && projectIds.has(task.project_id))).map(task => ({ id: `task-${task.id}`, date: task.task_date, source: '任务', title: task.title, detail: task.description, customer: customerName(task.customer_id) })),
    ...timelineEvents.filter(event => matches(event.product_id) || Boolean(event.project_id && projectIds.has(event.project_id))).map(event => ({ id: `timeline-${event.id}`, date: event.event_date, source: event.source || '系统记录', title: event.title, customer: customerName(event.customer_id) })),
  ]
  const history: ProductHistoryItem[] = rawHistory.filter(item => Boolean(item.date)).map(item => ({ ...item, date: item.date! })).sort((left, right) => right.date.localeCompare(left.date))
  const actualCustomers = linkedCustomers.filter(customer => customer.customer_tags?.includes('实际推进客户'))
  const historicalCustomers = linkedCustomers.filter(customer => customer.customer_tags?.includes('历史项目'))
  return <Modal title={`${product.product_code} · 客户历史`} close={close}><section className="product-history"><div className="product-history-intro"><div><code>{product.product_code}</code><h3>{product.product_name}</h3><p>以下内容仅来自已保存的客户关联、项目、跟进、邮件、任务及系统记录；不会补造日期或沟通事件。</p></div><span>{history.length} 条真实记录</span></div><div className="product-history-customers"><b>当前关联客户</b><div>{actualCustomers.length ? actualCustomers.map(customer => <span key={customer.id}>{customer.company_name} · 实际推进</span>) : <small>暂无明确标注的实际推进客户</small>}{historicalCustomers.map(customer => <span className="historical" key={customer.id}>{customer.company_name} · 历史项目</span>)}</div></div><div className="product-history-list">{history.length ? history.map(item => <article className="product-history-item" key={item.id}><time>{item.date}</time><div><small>{item.source}{item.customer ? ` · ${item.customer}` : ''}</small><b>{item.title}</b>{item.detail && <p>{item.detail}</p>}</div></article>) : <div className="product-history-empty"><Clock3 size={22}/><b>尚无可展示的客户历史</b><span>关联客户后，后续保存的项目、跟进、邮件、任务与系统记录会出现在这里。</span></div>}</div></section></Modal>
}
function ProductForm({product,close,submit,archive}:{product?:Product;archive?:ReactNode;close:()=>void;submit:(f:HTMLFormElement)=>Promise<void>}) { const csv = (items?: string[]) => (items || []).join(', '); return <Modal title={product ? `产品画像 · ${product.product_code}` : '添加产品画像'} close={close}><form onSubmit={async e=>{e.preventDefault();try { await submit(e.currentTarget) } catch (error) { alert(error instanceof Error ? error.message : '保存失败，请稍后重试。') }}}><div className="compliance-note">“已确认”表示画像中的应用、企业类型与证据已人工核对，可用于需求侧搜索；它不代表任何企业已经采购该产品。草稿产品不能用于需求侧搜客。</div><div className="form-grid"><Field label="产品名称 *" name="product_name" required defaultValue={product?.product_name}/><Field label="产品编号 *" name="product_code" required defaultValue={product?.product_code}/><Field label="产品分类" name="category" defaultValue={product?.category}/><Field label="简要应用说明" name="application" defaultValue={product?.application}/><label>画像状态<select name="profile_status" defaultValue={product?.profile_status || '草稿'}><option>草稿</option><option>已确认</option></select></label><label className="wide">技术关键词（逗号分隔）<textarea name="technical_keywords" defaultValue={csv(product?.technical_keywords)} placeholder="产品名称、牌号、材料或工艺技术词；供应工厂搜索使用"/></label><label className="wide">已确认下游应用（逗号分隔）<textarea name="confirmed_applications" defaultValue={csv(product?.confirmed_applications)} placeholder="仅填写产品官网、TDS、SDS、测试资料已证明的下游应用；需求侧搜索使用"/></label><label className="wide">目标行业（逗号分隔）<textarea name="target_industries" defaultValue={csv(product?.target_industries)} placeholder="例如包装、汽车、建材；按当前产品填写"/></label><label className="wide">目标企业类型（逗号分隔）<textarea name="target_company_types" defaultValue={csv(product?.target_company_types)} placeholder="例如配方商、加工厂、品牌方；按当前产品填写"/></label><label className="wide">排除规则（逗号分隔）<textarea name="exclusion_rules" defaultValue={csv(product?.exclusion_rules)} placeholder="例如贸易商、同行产品供应商、媒体；命中后进入排除"/></label><label className="wide">证据来源链接（逗号或换行分隔）<textarea name="evidence_urls" defaultValue={csv(product?.evidence_urls)} placeholder="产品官网、TDS、SDS、官方案例页 URL"/></label><label className="wide">产品描述<textarea name="description" defaultValue={product?.description} placeholder="产品特性、优势与边界"/></label><label className="wide">内部备注<textarea name="notes" defaultValue={product?.notes} placeholder="仅内部使用"/></label></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary">{product ? '保存产品画像' : '创建产品画像'}</button></div></form>{archive && <div className="profile-archive-action">{archive}</div>}</Modal> }
function FollowupForm({ customer, close, submit }: { customer: Customer; close: () => void; submit: (form: HTMLFormElement) => Promise<void> }) { const [saving,setSaving]=useState(false),[error,setError]=useState(''); return <Modal title={`添加跟进 · ${customer.company_name}`} close={close}><p>按真实沟通日期记录历史。列表按沟通日期显示最新约定，补录旧记录只进历史。要完成本次跟进并安排下次日期，请到“今日工作 → 我的待办”；阶段在“编辑客户”中修改。</p><form onSubmit={async event => { event.preventDefault(); if(saving)return; const form=event.currentTarget;setSaving(true);setError('');try { await submit(form) } catch (error) { setError(error instanceof Error ? error.message : '保存失败，请稍后重试。') } finally {setSaving(false)} }}>{error&&<p role="alert">{error}</p>}<div className="form-grid"><label>实际沟通日期 *<input name="date" type="text" placeholder="YYYY-MM-DD" pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}" required/></label><Field label="本次沟通约定的下一步" name="next_action"/><label className="wide">沟通内容 *<textarea name="content" required placeholder="记录客户反馈、技术确认或项目进展"/></label></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary" disabled={saving}>{saving?'正在保存，请勿重复提交…':'保存跟进'}</button></div></form></Modal> }
function QuoteManagement({ quotes, orders, customers, projects, products, emails, create, edit, revise, convert, orderSaved, importMailDrafts, invalidate }: { quotes: Quote[]; orders: SalesOrder[]; customers: Customer[]; projects: Project[]; products: Product[]; emails: MailEmail[]; create: () => void; edit: (quote: Quote) => void; revise: (quote: Quote) => Promise<void>; convert: (quote: Quote) => Promise<void>; orderSaved: (order: SalesOrder) => void; importMailDrafts: () => Promise<void>; invalidate:(quote:Quote)=>Promise<void> }) {
  const [selectedDrafts,setSelectedDrafts]=useState<string[]>([]),[reviewBusy,setReviewBusy]=useState(false),[reviewNotice,setReviewNotice]=useState('')
  const invalidateSelected=async()=>{const selected=quotes.filter(q=>q.status==='草稿'&&selectedDrafts.includes(q.id));if(!selected.length||reviewBusy||!confirm(`确认将选中的 ${selected.length} 条草稿标为已失效？原记录保留，不发送邮件。`))return;setReviewBusy(true);let done=0;const failures:string[]=[];for(const quote of selected){try{await invalidate(quote);done++}catch(e){failures.push((quote.quote_number||quote.id)+'：'+(e instanceof Error?e.message:'失败'))}}setSelectedDrafts([]);setReviewNotice(`作废成功 ${done} 条，失败 ${failures.length} 条。`+failures.join('；'));setReviewBusy(false)}
  const [query, setQuery] = useState('')
  const [quoteView,setQuoteView]=useState<'formal'|'draft'|'all'>('formal')
  const filtered = quotes.filter(quote => (quoteView==='all'||(quoteView==='draft'?quote.status==='草稿':quote.status!=='草稿')) && `${quote.quote_number || ''} ${customers.find(customer => customer.id === quote.customer_id)?.company_name || ''} ${quote.product_code || ''} ${quote.status}`.toLowerCase().includes(query.toLowerCase()))
  const active = quotes.filter(quote => ['待内部确认', '已发送', '客户议价'].includes(quote.status)).length
  const drafts = quotes.filter(quote => quote.status === '草稿').length
  const accepted = quotes.filter(quote => quote.status === '已接受').length
  const orderFor = (quote: Quote) => orders.find(order => order.quote_id === quote.id)
  const customerName = (id: string, product?: string) => {const customer=customers.find(row=>row.id===id);return customer ? customerIdentity({...customer,product_interest:product||customer.product_interest}).label : '客户待关联'}
  const projectName = (id?: string | null) => projects.find(project => project.id === id)?.project_name
  const productName = (quote: Quote) => products.find(product => product.id === quote.product_id || product.product_code === quote.product_code)?.product_name || quote.product_name_snapshot || '产品待确认'
  return <section className="page quote-management"><div className="page-heading"><div><p className="eyebrow"><ClipboardList size={13}/> FORMAL QUOTATION CONTROL</p><h1>报价管理</h1><p>正式报价、版本、真实发送凭证与订单转换在同一条商业链路内管理；内部供应成本只保存在内部字段。</p></div><div className="quote-page-actions"><button className="secondary" onClick={() => { if (window.confirm('仅会从已关联客户的报价相关邮件建立“草稿”；不会提取或猜测金额、数量、条款，也不会标记为已发送。是否继续？')) void importMailDrafts().catch(error => alert(error instanceof Error ? error.message : '邮件草稿导入失败。')) }}><Mail size={16}/> 从邮件生成草稿</button><button className="primary" onClick={create}><Plus size={17}/> 新建正式报价</button></div></div><div className="quote-kpis"><span><b>{quotes.length}</b> 报价记录</span><span><b>{drafts}</b> 待核对草稿</span><span><b>{active}</b> 待客户推进</span><span><b>{accepted}</b> 已接受</span><span><b>{orders.length}</b> 已转订单</span></div><div className="quote-safety-note">“已发送 / 客户议价 / 已接受”必须关联真实邮件，或由你填写实际发送的人工确认说明；系统不会根据客户阶段、金额或邮件主题自动认定已发送。</div><div className="audit-tabs" aria-label="报价范围">{([['formal','正式报价'],['draft','待核对草稿'],['all','全部记录']] as const).map(([id,label])=><button key={id} aria-pressed={quoteView===id} onClick={()=>setQuoteView(id)}>{label}（{id==='all'?quotes.length:id==='draft'?drafts:quotes.length-drafts}）</button>)}</div><p className="audit-caption">来源：报价记录；单位：条。草稿仅供内部核对，不代表已对客户报价。作废需在编辑中选择“已失效”，保留原记录。</p>{quoteView==='draft'&&<div className="audit-tabs"><button disabled={reviewBusy} onClick={()=>setSelectedDrafts(filtered.filter(q=>q.status==='草稿').map(q=>q.id))}>选择当前筛选草稿</button><button disabled={reviewBusy} onClick={()=>setSelectedDrafts([])}>清除选择</button><button disabled={reviewBusy||!selectedDrafts.length} onClick={()=>void invalidateSelected()}>{reviewBusy?'处理中…':`作废所选草稿（${selectedDrafts.length}）`}</button><p>建议创建后 7 天内核对；超期仅提醒，不自动作废。请逐条核实数量、条款及来源后保存。</p></div>}{reviewNotice&&<p role="status">{reviewNotice}</p>}<section className="quote-list-panel"><div className="table-tools"><label><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索报价编号、客户、产品或状态" /></label><span>{filtered.length} 条</span></div><div className="formal-quote-grid">{filtered.map(quote => { const order = orderFor(quote); return <article className="formal-quote-card" key={quote.id}>{quote.status==='草稿'&&<label className="audit-caption"><input type="checkbox" aria-label={'选择草稿 '+(quote.quote_number||quote.id)} checked={selectedDrafts.includes(quote.id)} disabled={reviewBusy} onChange={e=>setSelectedDrafts(ids=>e.target.checked?[...ids,quote.id]:ids.filter(id=>id!==quote.id))}/>选择待核对草稿 · {quote.created_at&&Date.now()-new Date(quote.created_at).getTime()>7*86400000?'超过建议核对期限':'待人工核对'}</label>}<header><div><small>{quote.quote_number || '历史报价'} · V{quote.version || 1}</small><b>{customerName(quote.customer_id, productName(quote))}</b><span>{projectName(quote.project_id) || '未关联项目'}</span></div><em className={`quote-status ${String(quote.status).replace(/\s/g, '-')}`}>{quote.status}</em></header><dl><div><dt>产品 / 规格</dt><dd>{quote.product_code || '待确认'} · {productName(quote)}{quote.specification ? ` · ${quote.specification}` : ''}</dd></div><div><dt>报价</dt><dd>{quote.amount != null ? `${quote.currency} ${quote.amount.toLocaleString()}` : quote.unit_price != null ? `${quote.currency} ${quote.unit_price} / ${quote.quantity_unit || '单位待确认'}` : '金额待确认'} · {quote.quantity || '数量待确认'}</dd></div><div><dt>贸易与交期</dt><dd>{[quote.incoterm || quote.trade_term, quote.loading_port, quote.destination_port, quote.lead_time].filter(Boolean).join(' · ') || '待确认'}</dd></div><div><dt>有效期 / 付款</dt><dd>{[quote.valid_until || '未设置有效期', quote.payment_terms].filter(Boolean).join(' · ')}</dd></div><div><dt>发送凭证</dt><dd>{quote.source_email_id ? '已关联真实邮件' : quote.manual_send_confirmed_at ? `人工确认：${quote.manual_send_note || '已记录'}` : '未记录，不能标记已发送'}</dd></div></dl>{quote.source_evidence_summary && <p className="quote-evidence">{quote.source_evidence_summary}</p>}{order && <div className="quote-order-link operational-order"><p>订单 {order.order_number} · {order.status}</p>{order.lead_time && <small>交期 {order.lead_time}</small>}<OperationalRecordEditor resource="sales_orders" record={order} title="编辑订单" subject={`${order.order_number} · ${customerName(order.customer_id)}`} fields={salesOrderFields(order.status)} saved={orderSaved}/></div>}<p className="audit-caption">{order?'已有关联订单，无需重复转换':quote.status!=='已接受'?'转订单条件：先补录实际发送凭证，并确认客户已接受。':'客户已接受，可转为订单。'}</p><footer><button className="secondary" onClick={() => edit(quote)}>编辑 / 补录发送凭证</button><button className="secondary" onClick={() => void revise(quote).catch(error => alert(error instanceof Error ? error.message : '创建版本失败。'))}>新版本</button><button className="primary" disabled={quote.status !== '已接受' || Boolean(order)} onClick={() => void convert(quote).catch(error => alert(error instanceof Error ? error.message : '转订单失败。'))}>{order ? '已转订单' : '转为订单'}</button></footer></article>})}</div>{!filtered.length && <div className="empty">暂无报价记录。可以新建正式报价，或从已关联的报价相关邮件建立待核对草稿。</div>}</section></section>
}
function QuoteForm({ quote, customer, customers, projects, products, emails, close, submit }: { quote?: Quote; customer?: Customer; customers: Customer[]; projects: Project[]; products: Product[]; emails: MailEmail[]; close: () => void; submit: (payload: any) => Promise<void> }) {
  const [customerId, setCustomerId] = useState(quote?.customer_id || customer?.id || customers[0]?.id || '')
  const customerProjects = projects.filter(project => project.customer_id === customerId)
  const customerEmails = emails.filter(email => email.customer_id === customerId && !email.is_internal_sender)
  const csv = (items?: string[]) => (items || []).join(', ')
  const statuses = ['草稿','待内部确认','已发送','客户议价','已接受','已失效','已拒绝']
  if (quote?.status && !statuses.includes(quote.status)) statuses.unshift(quote.status)
  return <Modal title={quote ? `${quote.quote_number || '报价'} · V${quote.version || 1}` : `新建正式报价${customer ? ` · ${customer.company_name}` : ''}`} close={close}><form onSubmit={async event => { event.preventDefault(); const value = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; const list = (key: string) => (value[key] || '').split(/[,，\n]/).map(item => item.trim()).filter(Boolean); const payload = { customer_id: value.customer_id, project_id: value.project_id || null, product_id: value.product_id || null, product_code: value.product_code || null, product_name_snapshot: value.product_name_snapshot || null, specification: value.specification || null, packaging: value.packaging || null, quantity: value.quantity || '待确认', quantity_unit: value.quantity_unit || null, unit_price: value.unit_price ? Number(value.unit_price) : null, amount: value.amount ? Number(value.amount) : null, currency: value.currency || 'USD', trade_term: value.incoterm || null, incoterm: value.incoterm || null, loading_port: value.loading_port || null, destination_port: value.destination_port || null, lead_time: value.lead_time || null, moq: value.moq || null, valid_until: value.valid_until || null, payment_terms: value.payment_terms || null, status: value.status || '草稿', source_email_id: value.source_email_id || null, source_evidence_summary: value.source_evidence_summary || null, manual_send_confirmed: value.manual_send_confirmed === 'on', manual_send_note: value.manual_send_note || null, internal_supplier_quote_refs: list('internal_supplier_quote_refs'), internal_technical_document_refs: list('internal_technical_document_refs'), internal_notes: value.internal_notes || null }; try { await submit(payload) } catch (error) { alert(error instanceof Error ? error.message : '保存失败，请稍后重试。') } }}><div className="quote-form-note">报价商业条款由你确认；“邮件证据”仅关联已经同步的真实邮件。内部供应商报价、成本和技术资料不会出现在任何客户可见内容中。</div><div className="form-grid"><label>客户 *<select name="customer_id" value={customerId} onChange={event => setCustomerId(event.target.value)} disabled={Boolean(customer)}>{customers.map(item => <option key={item.id} value={item.id}>{item.company_name}</option>)}</select></label><label>关联项目<select name="project_id" defaultValue={quote?.project_id || ''}><option value="">未关联项目</option>{customerProjects.map(project => <option key={project.id} value={project.id}>{project.project_name}</option>)}</select></label><label>关联产品<select name="product_id" defaultValue={quote?.product_id || ''}><option value="">未关联产品</option>{products.map(product => <option key={product.id} value={product.id}>{product.product_code} · {product.product_name}</option>)}</select></label><Field label="产品编号" name="product_code" defaultValue={quote?.product_code || customer?.product_interest || ''}/><Field label="产品名称快照" name="product_name_snapshot" defaultValue={quote?.product_name_snapshot || ''}/><Field label="规格 / 牌号" name="specification" defaultValue={quote?.specification || ''}/><Field label="包装" name="packaging" defaultValue={quote?.packaging || ''}/><Field label="数量" name="quantity" defaultValue={quote?.quantity || ''} placeholder="例如 25"/><Field label="数量单位" name="quantity_unit" defaultValue={quote?.quantity_unit || ''} placeholder="kg / drum / ton"/><Field label="单价" name="unit_price" type="number" defaultValue={quote?.unit_price != null ? String(quote.unit_price) : ''}/><Field label="总金额" name="amount" type="number" defaultValue={quote?.amount != null ? String(quote.amount) : ''}/><Field label="币种" name="currency" defaultValue={quote?.currency || 'USD'}/><label>Incoterms<select name="incoterm" defaultValue={quote?.incoterm || quote?.trade_term || ''}><option value="">待确认</option>{['EXW','FCA','FOB','CFR','CIF','CPT','CIP','DAP','DDP'].map(term => <option key={term}>{term}</option>)}</select></label><Field label="起运港" name="loading_port" defaultValue={quote?.loading_port || ''}/><Field label="目的港 / 地" name="destination_port" defaultValue={quote?.destination_port || ''}/><Field label="交期" name="lead_time" defaultValue={quote?.lead_time || ''}/><Field label="MOQ" name="moq" defaultValue={quote?.moq || ''}/><Field label="报价有效期" name="valid_until" type="date" defaultValue={quote?.valid_until || ''}/><Field label="付款条款" name="payment_terms" defaultValue={quote?.payment_terms || ''} placeholder="例如 T/T 30% deposit"/><label>状态<select name="status" defaultValue={quote?.status || '草稿'}>{['草稿','待内部确认','已发送','客户议价','已接受','已失效','已拒绝'].map(status => <option key={status}>{status}</option>)}</select></label><label>真实邮件凭证<select name="source_email_id" defaultValue={quote?.source_email_id || ''}><option value="">不关联邮件</option>{customerEmails.map(email => <option key={email.id} value={email.id}>{email.received_at.slice(0, 10)} · {email.subject}</option>)}</select></label><label className="wide">凭证说明<textarea name="source_evidence_summary" defaultValue={quote?.source_evidence_summary || ''} placeholder="例如：邮件中确认的报价版本、发送时间或客户反馈；未明确则保留待确认。"/></label><label className="wide checkbox-field"><input type="checkbox" name="manual_send_confirmed"/> 我已实际发送该报价，并在下方填写确认说明（不能用于推测性标记）</label><label className="wide">人工发送确认说明<textarea name="manual_send_note" defaultValue={quote?.manual_send_note || ''} placeholder="填写实际发送渠道、日期与可核对线索；未实际发送请留空。"/></label><label className="wide">内部供应商报价参考（仅内部）<textarea name="internal_supplier_quote_refs" defaultValue={csv(quote?.internal_supplier_quote_refs)} placeholder="供应商名称、报价单编号或内部链接；不向客户展示。"/></label><label className="wide">内部技术资料参考（仅内部）<textarea name="internal_technical_document_refs" defaultValue={csv(quote?.internal_technical_document_refs)} placeholder="TDS/SDS/测试资料编号或内部链接；不向客户展示。"/></label><label className="wide">内部备注<textarea name="internal_notes" defaultValue={quote?.internal_notes || ''}/></label></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary">保存正式报价</button></div></form></Modal>
}
function TaskForm({ tasks,pick,close, submit, customers, projects, products, initialDate }: {tasks:Task[];pick:(task:Task)=>void; close: () => void; submit: (form: HTMLFormElement) => Promise<void>; customers: Customer[]; projects: Project[]; products: Product[]; initialDate: string }) {
 const [customer,setCustomer]=useState(''),[name,setName]=useState('')
 const duplicates=tasks.filter(t=>t.status!=='Completed'&&(customer&&customer!=='external'?t.customer_id===customer:customer==='external'&&!!name.trim()&&externalName(t.description).toLowerCase()===name.trim().toLowerCase()))
 return <Modal title="新建待办" close={close}><form className="task-compose" onSubmit={async event => { event.preventDefault(); try { await submit(event.currentTarget) } catch (error) { alert(error instanceof Error ? error.message : '保存失败，请稍后重试。') } }}><div className="task-compose-fields"><label>待办事项<input autoFocus name="title" required placeholder="例如：跟进样品测试结果"/></label><label>日期 *<input name="task_date" type="date" defaultValue={initialDate} required/></label><label>关联客户<select name="customer_id" value={customer} onChange={e=>setCustomer(e.target.value)}><option value="">不关联客户</option><option value="external">填写未建卡客户</option>{customers.map(customer => <option key={customer.id} value={customer.id}>{customer.company_name} · {customer.country}</option>)}</select></label>{customer==='external'&&<label>客户名称<input required name="external_name" value={name} onChange={e=>setName(e.target.value)}/></label>}{duplicates.length>0&&<div role="status">已有未完成待办：{duplicates.map(t=><button type="button" key={t.id} onClick={()=>pick(t)}>打开已有待办 · {t.title}</button>)}</div>}<details><summary>更多选项</summary><div className="task-compose-extra"><label>优先级<select name="priority" defaultValue="normal"><option value="important">重要</option><option value="normal">普通</option><option value="low">低</option></select></label><label>分类<select name="category" defaultValue="外贸"><option>外贸</option><option>网站</option><option>设计</option><option>学习</option><option>生活</option><option>其他</option></select></label><Field label="开始时间" name="start_time" type="time"/><Field label="结束时间" name="end_time" type="time"/><Field label="预计分钟" name="estimated_minutes" type="number"/><label>关联项目<select name="project_id" defaultValue=""><option value="">不关联项目</option>{projects.map(project => <option key={project.id} value={project.id}>{project.project_name}</option>)}</select></label><label>关联产品<select name="product_id" defaultValue=""><option value="">不关联产品</option>{products.map(product => <option key={product.id} value={product.id}>{product.product_code} · {product.product_name}</option>)}</select></label><label className="wide">说明<textarea name="description" placeholder="补充任务背景、目标或注意事项"/></label></div></details></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary">保存待办</button></div></form></Modal> }
function DailyReviewForm({ close, submit, value, date }: { close: () => void; submit: (form: HTMLFormElement) => Promise<void>; value: DailyLog | null; date: string }) { return <Modal title={`${dateLabel(date)} · 今日复盘`} close={close}><form onSubmit={async event => { event.preventDefault(); try { await submit(event.currentTarget) } catch (error) { alert(error instanceof Error ? error.message : '保存失败，请稍后重试。') } }}><div className="form-grid"><label className="wide">今日完成<textarea name="summary" defaultValue={value?.summary || ''} placeholder="今天完成了哪些关键动作？"/></label><label className="wide">今日遇到问题<textarea name="problem" defaultValue={value?.problem || ''} placeholder="哪些事情卡住了？下一次如何更好处理？"/></label><label className="wide">明日重点<textarea name="tomorrow_plan" defaultValue={value?.tomorrow_plan || ''} placeholder="明天最关键的 1-3 件事"/></label><label>工作评分<select name="rating" defaultValue={value?.rating ? String(value.rating) : ''}><option value="">暂不评分</option><option value="1">★</option><option value="2">★★</option><option value="3">★★★</option><option value="4">★★★★</option><option value="5">★★★★★</option></select></label></div><div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary">保存复盘</button></div></form></Modal> }
function PasswordForm({ close }: { close: () => void }) { const [error, setError] = useState(''); const [saving, setSaving] = useState(false); return <Modal title="修改登录密码" close={close}><form onSubmit={async event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; if (values.password.length < 8) return setError('新密码至少需要 8 位。'); if (values.password !== values.confirm_password) return setError('两次输入的密码不一致。'); setSaving(true); setError(''); try { await api.updatePassword(values.password); alert('密码已更新，请使用新密码登录。'); close() } catch (reason) { setError(reason instanceof Error ? reason.message : '修改失败，请重新登录后再试。') } finally { setSaving(false) } }}><div className="password-hint">为保证安全，请设置至少 8 位的新密码。登录会话必须仍然有效。</div><div className="form-grid"><Field label="新密码 *" name="password" type="password" required/><Field label="确认新密码 *" name="confirm_password" type="password" required/></div>{error && <div className="login-error">{error}</div>}<div className="form-actions"><button type="button" onClick={close}>取消</button><button className="primary" disabled={saving}>{saving ? '正在更新…' : '更新密码'}</button></div></form></Modal> }
function Field({label,name,type='text',required=false,defaultValue,placeholder}:{label:string;name:string;type?:string;required?:boolean;defaultValue?:string;placeholder?:string}) { return <label>{label}<input name={name} type={type} required={required} defaultValue={defaultValue} placeholder={placeholder}/></label> }
function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}) { return <div className="modal-layer"><section className="modal"><div className="modal-head"><h2>{title}</h2><button className="close" onClick={close}><X size={20}/></button></div>{children}</section></div> }

function Login({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [forgot, setForgot] = useState(false)
  const recovery = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const recoveryToken = recovery.get('type') === 'recovery' ? recovery.get('access_token') : null
  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setLoading(true); setError('')
    const values = Object.fromEntries(new FormData(event.currentTarget))
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || (import.meta.env.PROD ? 'https://zhiwu-os-api.gjsx.uno' : 'http://localhost:8000')}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) })
      if (!response.ok) throw new Error('邮箱或密码不正确，请检查后重试。')
      const session = await response.json()
      sessionStorage.setItem('zhiwu-access-token', session.access_token)
      sessionStorage.setItem('zhiwu-account-email', String(values.email || '').trim().toLowerCase())
      onAuthenticated()
    } catch (reason) { setError(reason instanceof Error ? reason.message : '暂时无法登录，请稍后重试。') } finally { setLoading(false) }
  }
  if (recoveryToken) return <LoginFrame><RecoveryPassword token={recoveryToken}/></LoginFrame>
  if (forgot) return <LoginFrame><RecoveryRequest back={() => setForgot(false)}/></LoginFrame>
  return <LoginFrame><form className="login-form" onSubmit={login}><div className="mobile-brand brand"><div className="brand-mark"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="干就是学工作站"/></div><strong>干就是学工作站</strong></div><h2>密码登录</h2><p>使用你的工作站邮箱和密码登录。</p><label>登录邮箱<input type="email" name="email" placeholder="you@example.com" autoComplete="email" required /></label><label>密码<input type="password" name="password" placeholder="输入密码" autoComplete="current-password" required /></label>{error && <div className="login-error">{error}</div>}<button className="primary login-submit" disabled={loading}>{loading ? '正在验证…' : '安全登录'} <ArrowUpRight size={17}/></button><button type="button" className="demo-login" onClick={() => setForgot(true)}>忘记密码？</button></form></LoginFrame>
}
function LoginFrame({ children }: { children: ReactNode }) {
  return <main className="login-page">
    <section className="login-intro" aria-label="工作站介绍">
      <div className="brand">
        <div className="brand-mark"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt=""/></div>
        <strong>干就是学工作站</strong>
      </div>
      <div className="login-intro-copy">
        <h1>外贸工作台</h1>
        <p>集中管理客户跟进、产品资料和业务项目。</p>
      </div>
    </section>
    <section className="login-form-wrap" aria-label="账号登录">{children}</section>
  </main>
}
function RecoveryRequest({ back }: { back: () => void }) { const [error, setError] = useState(''); const [sent, setSent] = useState(false); const [loading, setLoading] = useState(false); return <form className="login-form" onSubmit={async event => { event.preventDefault(); const email = String(new FormData(event.currentTarget).get('email') || ''); setLoading(true); setError(''); try { await api.requestPasswordRecovery(email); setSent(true) } catch (reason) { setError(reason instanceof Error ? reason.message : '暂时无法发送重置邮件。') } finally { setLoading(false) } }}><h2>重置密码</h2><p>输入登录邮箱，我们会发送一个一次性的密码重置链接。</p><label>登录邮箱<input type="email" name="email" defaultValue="gjsxning@163.com" autoComplete="email" required /></label>{error && <div className="login-error">{error}</div>}{sent && <div className="recovery-success">若该邮箱已注册，重置链接已发送。请检查收件箱和垃圾邮件。</div>}<button className="primary login-submit" disabled={loading}>{loading ? '正在发送…' : '发送重置链接'} <ArrowUpRight size={17}/></button><button type="button" className="demo-login" onClick={back}>返回登录</button></form> }
function RecoveryPassword({ token }: { token: string }) { const [error, setError] = useState(''); const [saving, setSaving] = useState(false); const [done, setDone] = useState(false); return <form className="login-form" onSubmit={async event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; if (values.password.length < 8) return setError('新密码至少需要 8 位。'); if (values.password !== values.confirm_password) return setError('两次输入的密码不一致。'); setSaving(true); setError(''); try { await api.updatePassword(values.password, token); window.history.replaceState(null, '', window.location.pathname); setDone(true) } catch (reason) { setError(reason instanceof Error ? reason.message : '重置链接已失效，请重新申请。') } finally { setSaving(false) } }}><h2>设置新密码</h2><p>为你的干就是学工作站设置一个新的登录密码。</p>{done ? <div className="recovery-success">密码已更新。请刷新页面后使用新密码登录。</div> : <><label>新密码<input type="password" name="password" autoComplete="new-password" required /></label><label>确认新密码<input type="password" name="confirm_password" autoComplete="new-password" required /></label>{error && <div className="login-error">{error}</div>}<button className="primary login-submit" disabled={saving}>{saving ? '正在更新…' : '更新密码'} <ArrowUpRight size={17}/></button></>}</form> }

function DashboardCockpit({ customers, projects, commitments, emails, tasks, today, onOpenCRM, onOpenMail, onOpenTasks, onOpenCommitments, openCustomer, openEmail }: { customers: Customer[]; projects: Project[]; commitments: TradeCommitment[]; emails: MailEmail[]; tasks: Task[]; today: string; onOpenCRM: () => void; onOpenMail: () => void; onOpenTasks: () => void; onOpenCommitments: () => void; openCustomer: (customer: Customer) => void; openEmail: (email: MailEmail) => void }) {
  const now = new Date().toISOString().slice(0, 10)
  const customerFor = (id: string) => customers.find(customer => customer.id === id)
  const dateLabel = (date?: string | null) => { if (!date) return '未设日期'; const value=new Date(date.length===10?date+'T12:00:00':date); return Number.isNaN(value.getTime())?'日期待核':value.toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit'}) }
  const isOverdue = (date?: string | null) => Boolean(date && date < now)
  const active = commitments.filter(item => item.status !== '已兑现')
  const ourCommitments = active.filter(item => ['我方待办', '待核对'].includes(item.status)).sort((a, b) => `${a.due_date || '9999'}${a.title}`.localeCompare(`${b.due_date || '9999'}${b.title}`))
  const waitingCommitments = active.filter(item => item.status === '等待客户').sort((a, b) => `${a.due_date || '9999'}${a.title}`.localeCompare(`${b.due_date || '9999'}${b.title}`))
  const overdueCustomers = customers.filter(customer => customer.next_followup_date && customer.next_followup_date < now && !['Won', 'Lost', 'Maintain Relationship'].includes(customer.customer_stage)).sort((a, b) => a.next_followup_date.localeCompare(b.next_followup_date))
  const todayTasks = tasks.filter(task => task.task_date === now && task.status !== 'Completed').sort((a, b) => `${a.start_time || ''}${a.title}`.localeCompare(`${b.start_time || ''}${b.title}`))
  const businessEmails = emails.filter(email => !email.is_internal_sender && Boolean(email.customer_id) && ['unread', 'new_lead', 'linked'].includes(email.status)).sort((a, b) => b.received_at.localeCompare(a.received_at)).slice(0, 4)
  const urgent = [...ourCommitments.filter(item => isOverdue(item.due_date)), ...ourCommitments.filter(item => !isOverdue(item.due_date)), ...overdueCustomers.map(customer => ({ id: `customer-${customer.id}`, customer_id: customer.id, title: customer.next_action?.[0] || customer.status_label || '确认下一步客户跟进', due_date: customer.next_followup_date, category: '客户跟进', status: '我方待办' as const, evidence_reference: '客户 CRM 跟进日期', next_action: customer.next_action?.[0] || null }))].slice(0, 5)
  const riskCount = ourCommitments.filter(item => isOverdue(item.due_date) || item.status === '待核对').length + overdueCustomers.length
  return <section className="page dashboard cockpit-page"><div className="cockpit-hero"><div><p className="eyebrow"><span className="pulse"/> TODAY'S TRADE COCKPIT · {today}</p><h1>今天先把生意往前推</h1><p>只显示能推进、需要等待或可能失约的真实业务记录；系统通知邮件不占这里。</p></div><button className="primary" onClick={onOpenCommitments}><Handshake size={16}/> 打开承诺台账</button></div>
    <section className="cockpit-priority panel"><div className="cockpit-priority-head"><div><p className="eyebrow"><Flame size={13}/> FIRST THINGS FIRST</p><h2>今天必须处理</h2><span>先完成我方可控动作；等待客户的事项不混在待办里。</span></div><button onClick={onOpenTasks}>查看每日计划 <ChevronRight size={15}/></button></div>{urgent.length ? <div className="cockpit-priority-list">{urgent.map((item, index) => { const customer = customerFor(item.customer_id); return <button key={item.id} className={`cockpit-priority-row ${isOverdue(item.due_date) ? 'overdue' : ''}`} onClick={() => customer ? openCustomer(customer) : onOpenCommitments()}><span className="cockpit-rank">{index + 1}</span><div><small>{customer ? `${customer.country} · ${customer.contact_person || customer.company_name}` : '承诺台账'} · {item.category}</small><b>{customer?.company_name || '待关联客户'}：{item.title}</b><span>{item.status === '待核对' ? '先人工核对证据，再决定是否执行。' : item.evidence_reference || item.next_action || '打开记录查看证据与下一步。'}</span></div><time>{isOverdue(item.due_date) ? `逾期 ${dateLabel(item.due_date)}` : dateLabel(item.due_date)}</time><ChevronRight size={16}/></button> })}</div> : <div className="cockpit-empty"><CircleCheck size={20}/><b>当前没有明确的我方待办</b><span>可以从承诺台账、客户跟进或每日计划补充下一步。</span></div>}</section>
    <div className="cockpit-metrics"><button onClick={onOpenCommitments}><span className="cockpit-metric-icon own"><ClipboardList size={18}/></span><div><b>{ourCommitments.length}</b><span>我方待办 / 待核对</span></div><ChevronRight size={15}/></button><button onClick={onOpenCommitments}><span className="cockpit-metric-icon wait"><Clock3 size={18}/></span><div><b>{waitingCommitments.length}</b><span>等待客户回复</span></div><ChevronRight size={15}/></button><button onClick={onOpenCRM}><span className="cockpit-metric-icon risk"><ShieldCheck size={18}/></span><div><b>{riskCount}</b><span>风险或逾期需处理</span></div><ChevronRight size={15}/></button><button onClick={onOpenMail}><span className="cockpit-metric-icon mail"><Mail size={18}/></span><div><b>{businessEmails.length}</b><span>待处理客户邮件</span></div><ChevronRight size={15}/></button></div>
    <div className="cockpit-columns"><section className="panel cockpit-queue"><PanelTitle title="我方待办" action="进入承诺台账" onAction={onOpenCommitments}/>{ourCommitments.length ? ourCommitments.slice(0, 4).map(item => { const customer = customerFor(item.customer_id); return <button key={item.id} onClick={() => customer ? openCustomer(customer) : onOpenCommitments()}><span className={`cockpit-status ${item.status === '待核对' ? 'verify' : 'own'}`}>{item.status === '待核对' ? '待核对' : '我方'}</span><div><b>{customer ? customerIdentity(customer).label : '客户待关联'} · {item.title}</b><small>{item.next_action || item.evidence_reference || '打开承诺记录查看下一步'}</small></div><time>{dateLabel(item.due_date)}</time></button> }) : <p className="detail-empty">暂无我方承诺待办。</p>}</section><section className="panel cockpit-queue waiting"><PanelTitle title="等待客户" action="查看承诺台账" onAction={onOpenCommitments}/>{waitingCommitments.length ? waitingCommitments.slice(0, 4).map(item => { const customer = customerFor(item.customer_id); return <button key={item.id} onClick={() => customer ? openCustomer(customer) : onOpenCommitments()}><span className="cockpit-status wait">等待</span><div><b>{customer ? customerIdentity(customer).label : '客户待关联'} · {item.title}</b><small>{item.next_action || '等待客户回复；不自动视为客户确认。'}</small></div><time>{dateLabel(item.due_date)}</time></button> }) : <p className="detail-empty">暂无明确标记为“等待客户”的事项。</p>}</section><section className="panel cockpit-queue"><PanelTitle title="需要关注" action="进入 CRM" onAction={onOpenCRM}/>{overdueCustomers.length ? overdueCustomers.slice(0, 4).map(customer => <button key={customer.id} onClick={() => openCustomer(customer)}><span className="cockpit-status risk">逾期</span><div><b>{customerIdentity(customer).label}</b><small>{customer.next_action?.[0] || customer.status_label || '没有明确下一步'}</small></div><time>{dateLabel(customer.next_followup_date)}</time></button>) : <p className="detail-empty">没有逾期客户跟进。</p>}</section></div>
    <div className="cockpit-columns cockpit-lower"><section className="panel cockpit-queue"><PanelTitle title="客户邮件待处理" action="进入邮件中心" onAction={onOpenMail}/>{businessEmails.length ? businessEmails.map(email => { const customer = customerFor(email.customer_id!); return <button key={email.id} onClick={() => openEmail(email)}><span className="cockpit-status mail"><Mail size={13}/></span><div><b>{customer?.company_name || colleagueLabel(email.sender) || email.sender_name || email.sender} · {email.subject || '无主题'}</b><small>{email.content_preview || '打开邮件查看完整原文与事实卡'}</small></div><time>{dateLabel(email.received_at)}</time></button> }) : <p className="detail-empty">暂无需要处理的已关联客户邮件。</p>}</section><section className="panel cockpit-queue"><PanelTitle title="今天已有任务" action="进入每日计划" onAction={onOpenTasks}/>{todayTasks.length ? todayTasks.slice(0, 4).map(task => <button key={task.id} onClick={onOpenTasks}><span className="cockpit-status own">待办</span><div><b>{task.title}</b><small>{task.description || task.category}</small></div><time>{task.start_time || '今天'}</time></button>) : <div className="cockpit-empty"><ClipboardList size={20}/><b>今天还没有任务</b><span>先从“今天必须处理”挑一件，写入每日计划。</span></div>}</section></div>
    <section className="panel cockpit-temperature"><PanelTitle title="业务温度计" action="进入 CRM" onAction={onOpenCRM}/><div><span><b>{projects.filter(project => !['Won', 'Lost'].includes(project.stage)).length}</b>推进中的项目</span><span><b>{customers.filter(customer => ['Quotation', 'Quoted'].includes(customer.customer_stage)).length}</b>报价沟通</span><span><b>{customers.filter(customer => customer.customer_stage.includes('Sample') || customer.customer_stage.includes('Technical')).length}</b>样品 / 技术验证</span><span><b>{customers.filter(customer => customer.customer_stage === 'Won').length}</b>已成交</span></div></section>
  </section>
}

function SupplierEditForm({ supplier, close, submit }: { supplier: Supplier; close: () => void; submit: (supplier: Omit<Supplier, 'id' | 'created_at'>) => Promise<void> }) {
  const [saving, setSaving] = useState(false)
  const csv = (items?: string[]) => (items || []).join(', ')
  return <Modal title={`编辑供应商 · ${supplier.company_name}`} close={close}><form onSubmit={async event => {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    const list = (value: string) => value.split(/[,，\n]/).map(item => item.trim()).filter(Boolean)
    setSaving(true)
    try {
      await submit({
        company_name: values.company_name.trim(), english_name: values.english_name.trim() || null,
        country: values.country.trim() || 'China', province: values.province.trim() || null, city: values.city.trim() || null,
        address: values.address.trim() || null, website: values.website.trim() || null,
        supplier_type: values.supplier_type as Supplier['supplier_type'], export_status: values.export_status as Supplier['export_status'],
        main_phone: values.main_phone.trim() || null, main_email: values.main_email.trim() || null, wechat: values.wechat.trim() || null,
        product_keywords: list(values.product_keywords), product_categories: list(values.product_categories), supplier_tags: list(values.supplier_tags),
        current_status: values.current_status as Supplier['current_status'], last_contact_date: values.last_contact_date || null,
        next_action: values.next_action.trim() || null, next_followup_date: values.next_followup_date || null,
        notes: values.notes.trim() || null, risk_notes: values.risk_notes.trim() || null,
      })
    } catch (error) {
      alert(error instanceof Error ? error.message : '保存失败，请稍后重试。')
    } finally { setSaving(false) }
  }}><div className="form-grid">
    <Field label="公司名称 *" name="company_name" required defaultValue={supplier.company_name}/><Field label="英文名" name="english_name" defaultValue={supplier.english_name || ''}/>
    <Field label="国家" name="country" defaultValue={supplier.country || 'China'}/><Field label="省份 / 地区" name="province" defaultValue={supplier.province || ''}/><Field label="城市" name="city" defaultValue={supplier.city || ''}/>
    <label>公司类型<select name="supplier_type" defaultValue={supplier.supplier_type}><option>待确认</option><option>工厂</option><option>贸易商</option></select></label><label>出口能力<select name="export_status" defaultValue={supplier.export_status}><option>待确认</option><option>可出口</option><option>不可出口</option></select></label>
    <Field label="销售电话 / 总机" name="main_phone" defaultValue={supplier.main_phone || ''}/><Field label="邮箱" name="main_email" type="email" defaultValue={supplier.main_email || ''}/><Field label="微信" name="wechat" defaultValue={supplier.wechat || ''}/><Field label="官网" name="website" defaultValue={supplier.website || ''}/>
    <Field label="产品关键词（逗号分隔）" name="product_keywords" defaultValue={csv(supplier.product_keywords)}/><Field label="产品分类（逗号分隔）" name="product_categories" defaultValue={csv(supplier.product_categories)}/><Field label="供应商标签（逗号分隔）" name="supplier_tags" defaultValue={csv(supplier.supplier_tags)}/>
    <label>当前状态<select name="current_status" defaultValue={supplier.current_status}>{['待联系','已询价','等 TDS','等报价','等样品','技术评估','已合作','暂停','淘汰'].map(value => <option key={value}>{value}</option>)}</select></label><label>最近联系日期<input name="last_contact_date" type="date" defaultValue={supplier.last_contact_date || ''}/></label><label>下次跟进日期<input name="next_followup_date" type="date" defaultValue={supplier.next_followup_date || ''}/></label>
    <label className="wide">地址<textarea name="address" defaultValue={supplier.address || ''}/></label><label className="wide">下一步<textarea name="next_action" defaultValue={supplier.next_action || ''}/></label><label className="wide">风险备注<textarea name="risk_notes" defaultValue={supplier.risk_notes || ''}/></label><label className="wide">内部备注<textarea name="notes" defaultValue={supplier.notes || ''}/></label>
  </div><div className="form-actions"><button type="button" onClick={close} disabled={saving}>取消</button><button className="primary" disabled={saving}>{saving ? '正在保存…' : '保存修改'}</button></div></form></Modal>
}

createRoot(document.getElementById('root')!).render(<App />)









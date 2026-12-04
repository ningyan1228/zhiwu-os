import { mkdirSync, cpSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { applyDatabaseCopy, applyInquiryIdentity, polishKnowledge } from './polish-knowledge.mjs'

// Only this audited public revision is imported. Private imports are never copied.
const revision = '96c910ee5e35ef87a159cc9eb5117ab9502fd116'
const cache = resolve('.knowledge-source')
if (!process.env.KNOWLEDGE_SOURCE) {
  mkdirSync(cache, {recursive:true})
  if (!existsSync(join(cache, revision + '.tar.gz'))) execFileSync('curl', ['--fail','--location','--retry','3',`https://codeload.github.com/ningyan1228/knowledge-workbench/tar.gz/${revision}`,'-o',join(cache,revision + '.tar.gz')], {stdio:'inherit'})
  execFileSync('tar',['-xzf',join(cache,revision + '.tar.gz'),'-C',cache])
}
const source = process.env.KNOWLEDGE_SOURCE || join(cache,`knowledge-workbench-${revision}`)
const target = resolve('src/knowledge-generated')
mkdirSync(target,{recursive:true})
cpSync(join(source,'src'),target,{recursive:true})
cpSync(resolve('src/knowledge-overrides/GlobalLeadMap.tsx.template'), join(target, 'features/market/GlobalLeadMap.tsx'))
// Assets are namespaced; no research, private imports, credentials or source docs.
if (existsSync(join(source,'public'))) cpSync(join(source,'public'),resolve('public/knowledge'),{recursive:true})
function walk(dir) { return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]) }
for (const file of walk(target)) {
  if (!/\.(tsx?|css)$/.test(file)) continue
  let text=readFileSync(file,'utf8')
  if (file.endsWith('.css')) {
    text=text.replaceAll(':root',':host').replace(/(^|[{},]\s*)body(?=[\s{.#:[>,])/gm,'$1:host')
    text=text.replace(/:host\[([^\]]+)\]/g,':host([$1])')
  } else {
    text=text.replace(/\bLinkedin\b/g,'Link2')
    text=text.replace(/^import\s+['"][^'"\n]+\.css['"];?\s*$/gm,'')
    text=text.replaceAll('import.meta.env.BASE_URL',"(import.meta.env.BASE_URL + 'knowledge/')")
    // DOM lookups must resolve inside the module's style-isolated root.
    if (/document\.(getElementById|querySelector|activeElement)/.test(text)) {
      text="import { knowledgeDocument } from '@/KnowledgeDocument'\n"+text
      text=text.replace(/document\.(getElementById|querySelectorAll|querySelector|activeElement)/g,'knowledgeDocument().$1')
      text=text.replaceAll('window.knowledgeDocument()', 'knowledgeDocument()')
    }
  }
  writeFileSync(file,text)
}
const publicData=join(target,'features/market/usePublicLeadData.ts')
writeFileSync(publicData,readFileSync(publicData,'utf8').replace("new URL((import.meta.env.BASE_URL + 'knowledge/'),window.location.href)","new URL('https://ningyan1228.github.io/knowledge-workbench/')"))
const authFile=join(target,'lib/supabase.ts')
writeFileSync(authFile,"import { knowledgeConfig } from '@/knowledgeConfig'\n"+readFileSync(authFile,'utf8').replaceAll('import.meta.env.VITE_SUPABASE_URL','knowledgeConfig.url').replaceAll('import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY','knowledgeConfig.publishableKey').replaceAll('import.meta.env.VITE_API_BASE_URL','knowledgeConfig.api'))
const app=join(target,'App.tsx')
let text=readFileSync(app,'utf8')
text=text.replace('export function App() {','export function App() {')
text=text.replace(/useEffect\(\(\) => \{ document.documentElement.dataset.theme = dark[^\n]+/,'// Theme is owned by the host workspace.')
// Remove the duplicate shell while preserving every original page and dialog.
const start=text.indexOf('    <aside '), end=text.indexOf('      {!hasSupabaseConfig',start)
if(start<0||end<0) throw new Error('Knowledge shell changed; review adapter before updating revision')
text=text.slice(0,start)+'    <main className="main-area">\n'+text.slice(end)
const studioStart = text.indexOf('function Studio(')
const studioEnd = text.indexOf('function SettingsPage(', studioStart)
if (studioStart < 0 || studioEnd < 0) throw new Error('Knowledge studio layout changed')
const studio = text.slice(studioStart, studioEnd)
const studioFormEnd = '</section></div></> }'
const studioSaveNotice = "setMessage('草稿已保存到你的私人资料库，状态为“待复核”，不会自动发布。')"
if (!studio.includes(studioFormEnd) || !studio.includes(studioSaveNotice)) throw new Error('Knowledge studio save form changed')
const studioWithEditing = studio
  .replace("const [topic, setTopic] = useState('')", "const [topic, setTopic] = useState('')\n  const [draftRevision, setDraftRevision] = useState(0)")
  .replace(studioSaveNotice, `${studioSaveNotice}; setDraftRevision(value => value + 1)`)
  .replace(studioFormEnd, '</section></div><StudioDrafts productKey={product.id} refreshKey={draftRevision}/></> }')
text = "import { StudioDrafts } from '@/StudioDrafts'\n" + text.slice(0, studioStart) + studioWithEditing + text.slice(studioEnd)
writeFileSync(app,text)
polishKnowledge(target)
cpSync(resolve('src/knowledge-overrides/customerFollowup.ts'),join(target,'lib/customerFollowup.ts'))
console.log(`Prepared public knowledge module ${revision}`)

await import('./prepare-overview.mjs')

// Respect a source ledger's explicitly declared contact-priority ordering.
const followupView=join(target,'features/market/FollowupViews.tsx')
writeFileSync(followupView,readFileSync(followupView,'utf8').replace("const defaultOrder = 'schedule'","const defaultOrder = document.metadata.default_sort_field === 'contact_priority_rank' ? 'priority' : 'schedule'"))
const mapWorkspace = join(target, 'features/market/CustomerMapWorkspace.tsx')
writeFileSync(mapWorkspace, readFileSync(mapWorkspace, 'utf8').replace('className="explorer-profile"', 'className="explorer-profile" data-product={activeLead.productId}'))


const leadCardFile = join(target, 'features/market/LeadCard.tsx')
const leadCardSource = readFileSync(leadCardFile, 'utf8')
writeFileSync(leadCardFile, leadCardSource.replace('<div className="customer-card-meta">', '<div className="customer-card-meta"><h3 className="atlas-business-title">业务与开发</h3>'))

// The map inspector shows the source alongside its short business summary.
writeFileSync(leadCardFile, readFileSync(leadCardFile, 'utf8')
  .replace("variant?: 'card' | 'row'", "variant?: 'card' | 'row' | 'inspector'")
  .replace('showContacts = true }: { lead: PublicLead; showContacts?: boolean', 'showContacts = true, inspector = false }: { lead: PublicLead; showContacts?: boolean; inspector?: boolean')
  .replace('<details className="customer-business-evidence">', '<details open={inspector || undefined} className="customer-business-evidence">')
  .replace('<BusinessEvidence lead={lead} />', '<BusinessEvidence lead={lead} inspector={variant === "inspector"} />'))
writeFileSync(mapWorkspace, readFileSync(mapWorkspace, 'utf8').replace('<LeadCard key={activeLead.id}', '<LeadCard variant="inspector" key={activeLead.id}'))

const marketViewFile = join(target, 'features/market/MarketIntelligence.tsx')
const marketView = readFileSync(marketViewFile, 'utf8')
writeFileSync(marketViewFile, marketView.replace('<span>产品</span><ProductPicker value={productId} onChange={onProduct} />', '<span>产品</span><select aria-label="按产品筛选" value={productId} onChange={e=>onProduct(e.target.value)}><option value="all">全部产品</option>{marketProducts.map(product=><option key={product.id} value={product.id}>{product.name}</option>)}</select>'))
const controlsFile = join(target, 'features/market/LeadWorkbench.tsx')
writeFileSync(controlsFile, readFileSync(controlsFile, 'utf8')
  .replace('<div className="work-business-filters" role="group"', '<details className="atlas-filter-group"><summary>行业、应用与开发条件</summary><div className="work-business-filters" role="group"')
  .replace('{advancedContent}', '</details><details className="atlas-filter-group"><summary>收录日期与名单管理</summary>{advancedContent}')
  .replace('<LeadListManager work={work} leads={leads} />', '<LeadListManager work={work} leads={leads} /></details>'))


const galleryMarket = readFileSync(marketViewFile, 'utf8')
writeFileSync(marketViewFile, "import { CountryGallery } from '@/CountryGallery'\n" + galleryMarket.replace('  const customerView =', "  if (currentRoute[1] === 'gallery') return <CountryGallery leads={data.leads}/>\n  const customerView ="))

// Both entry points use the same source cards and account-backed editorial text.
const originalIntel = readFileSync(app,'utf8')
const editableIntel = originalIntel
  .replace('function Intelligence() {', 'export function Intelligence({brief=false}:{brief?:boolean}={}) { return <EditorialProvider><IntelligenceFeed brief={brief}/></EditorialProvider> }\nfunction IntelligenceFeed({brief}:{brief:boolean}) {')
  .replace(/(function IntelligenceFeed[\s\S]*?)(  return <>)/, '$1  if (brief) return loaded ? <BriefList items={actual.length ? actual.map(a=>({id:a.id,title:a.title,summary:summaries[a.id]?.summary_zh || a.content_text || "",excerpt:a.content_text || undefined,label:a.kind,url:a.canonical_url})) : articles.map(a=>({id:a.id,title:a.title,summary:a.relevance,label:a.source+" · 候选来源",url:a.sourceUrl}))}/> : <p role="status">正在读取情报…</p>\n$2')
  .replace('<div className="article-list">{actual.length', '<div className="article-list"><ManualIntelligence category={category} showNews={()=>setCategory("全部")}/>{actual.length')
  .replace("...new Set((actual.length ? actual : articles).map(a => a.kind))", "...new Set(['行业资讯', ...(actual.length ? actual : articles).map(a => a.kind)])")
  .replace(/<h2>\{article.title\}<\/h2><p>\{(summaries\[article.id\][^}]+)\}<\/p>/, '<EditorialCopy id={article.id} title={article.title} summary={$1}/>')
  .replace('<h2>{article.title}</h2><p>{article.summary}</p>', '<EditorialCopy id={article.id} title={article.title} summary={article.summary} preview={article.relevance}/>')
if ((editableIntel.match(/<EditorialCopy /g)||[]).length !== 2) throw Error('Review industry intelligence card adapter')
writeFileSync(app,"import { BriefList, EditorialCopy, EditorialProvider, ManualIntelligence } from '../EditorialCopy'\n"+editableIntel)

// The unified bundle pins the UI, while customer intake dates are published independently.
const leadHook = readFileSync(publicData,'utf8')
const hookReturn = '  return {leads,status,message,revision,refresh}'
const timelineFile = join(target,'features/market/LeadTimelineControls.tsx')
const timelineSource = readFileSync(timelineFile,'utf8')
const marketWithTimeline = readFileSync(marketViewFile,'utf8')
if (!leadHook.includes(hookReturn) || !timelineSource.includes('hideOrder = false') ||
    !marketWithTimeline.includes('<LeadTimelineControls hideOrder')) throw Error('Review initial customer snapshot integration')
writeFileSync(publicData, leadHook.replace(hookReturn,
  '  useEffect(()=>{ void refresh() },[])\n'+hookReturn))
writeFileSync(timelineFile, timelineSource
  .replace('hideOrder = false','snapshotReady = true, hideOrder = false')
  .replace('hideOrder?: boolean;', 'snapshotReady?: boolean; hideOrder?: boolean;')
  .replace('{counts.today}<small> 家</small>',"{snapshotReady ? counts.today : '—'}{snapshotReady && <small> 家</small>}")
  .replace('{counts.last7}<small> 家</small>',"{snapshotReady ? counts.last7 : '—'}{snapshotReady && <small> 家</small>}"))
writeFileSync(marketViewFile,marketWithTimeline.replace('<LeadTimelineControls hideOrder','<LeadTimelineControls snapshotReady={data.revision > 0} hideOrder'))

// Reject truncated/null private responses instead of treating them as valid snapshots.
writeFileSync(join(target,'lib/followupApi.ts'),readFileSync(resolve('src/knowledge-overrides/followupApi.ts'),'utf8').replace("'../knowledge-generated/lib/supabase'", "'./supabase'"))

// The results dashboard refreshes the published customer catalog and both record sources.
const resultsFile = join(target,'features/market/OutreachResults.tsx')
cpSync(resolve('src/knowledge-overrides/OutreachResults.tsx.template'), resultsFile)
cpSync(resolve('src/knowledge-overrides/OutreachDashboard.css'), join(target,'features/market/OutreachDashboard.css'))
const resultsMarket = readFileSync(marketViewFile,'utf8')
const originalResultsProps = 'leads={data.leads} ledger={ledger} work={work}'
if (!resultsMarket.includes('<OutreachResults') || !resultsMarket.includes(originalResultsProps)) throw new Error('Review the outreach results route adapter')
writeFileSync(marketViewFile, resultsMarket
  .replace(originalResultsProps, 'data={data} ledger={ledger} work={work}')
  .replace('  const tab = marketTabForRoute(currentRoute[1], preferredView)', '  const tab = marketTabForRoute(currentRoute[1], preferredView)\n  useEffect(() => { if (tab === "results") void data.refresh() }, [tab])')
  .replace('    <header className="page-heading market-heading">', '    {tab !== "results" && <header className="page-heading market-heading">')
  .replace('<MarketConnectionStatus ledger={ledger} work={work} />}</header>', '<MarketConnectionStatus ledger={ledger} work={work} />}</header>}'))
const refreshSource = readFileSync(publicData,'utf8')
if (!refreshSource.includes('if (active.current) return') || !refreshSource.includes('setMessage(`已刷新 · ${time}`)')) throw new Error('Review customer catalog refresh contract')
writeFileSync(publicData, refreshSource
  .replace('if (active.current) return', 'if (active.current) return false')
  .replace('        return\n', '        return false\n')
  .replace('      setMessage(`已刷新 · ${time}`)', '      setMessage(`已刷新 · ${time}`)\n      return true')
  .replace('    } finally { clearTimeout(timer);', '      return false\n    } finally { clearTimeout(timer);'))
const ledgerFile = join(target,'features/market/useOutreachLedger.ts')
const ledgerSource = readFileSync(ledgerFile,'utf8')
const ledgerStart = ledgerSource.indexOf('  const refresh =')
const ledgerEnd = ledgerSource.indexOf('  useEffect(', ledgerStart)
if (ledgerStart < 0 || ledgerEnd < ledgerStart) throw new Error('Review the outreach ledger refresh contract')
const recordRefresh = ledgerSource.slice(ledgerStart, ledgerEnd)
  .replace(/^( +)return$/gm, '$1return false')
  .replace("setState({ status: 'ready', sends, error: null })", "setState({ status: 'ready', sends, error: null })\n      return true")
  .replace("error.message : '无法读取共享发送记录' })", "error.message : '无法读取共享发送记录' })\n      return false")
writeFileSync(ledgerFile, ledgerSource.slice(0, ledgerStart)+recordRefresh+ledgerSource.slice(ledgerEnd))

// Apply result changes against the current record and reject overlapping writes.
cpSync(resolve('src/knowledge-overrides/resultRecordChanges.ts.template'), join(target,'lib/resultRecordChanges.ts'))
cpSync(resolve('src/knowledge-overrides/ResultRecordPanel.tsx.template'), join(target,'features/market/ResultRecordPanel.tsx'))
const workStorageFile = join(target,'lib/leadWorkStorage.ts')
const workStorage = readFileSync(workStorageFile,'utf8')
const saveWorkStart = workStorage.indexOf('export async function saveLeadWork(')
const saveWorkEnd = workStorage.indexOf('export async function saveLeadList(', saveWorkStart)
if (saveWorkStart < 0 || saveWorkEnd < saveWorkStart) throw new Error('Review record storage integration')
writeFileSync(workStorageFile, workStorage.slice(0, saveWorkStart)+`
type WorkPatch = Partial<Omit<LeadWorkRecord, 'companyKey'>>
export type WorkUpdate = WorkPatch | ((current: LeadWorkRecord) => WorkPatch)

export async function saveLeadWork(ownerId: string, companyKey: string, update: WorkUpdate) {
  const objectId = await companyWorkId(companyKey)
  const scope = { owner_id: ownerId, object_type: leadWorkObjectType, object_id: objectId }
  const current = await db().from('bookmarks_notes').select('note,bookmarked,updated_at').match(scope).maybeSingle()
  if (current.error) throw current.error
  const currentNote = parseNote(current.data?.note ?? null)
  const favorite = current.data?.bookmarked ?? false
  const patch = typeof update === 'function' ? update(normalizeWorkRecord({ ...currentNote, favorite }, companyKey)) : update
  const record = normalizeWorkRecord({ ...currentNote, favorite, ...patch }, companyKey)
  const values = { bookmarked: record.favorite, note: JSON.stringify(record) }
  const saved = current.data
    ? await db().from('bookmarks_notes').update(values).match(scope).eq('updated_at', current.data.updated_at).select('object_id').maybeSingle()
    : await db().from('bookmarks_notes').insert({ ...scope, ...values }).select('object_id').maybeSingle()
  if (saved.error?.code === '23505' || (!saved.error && !saved.data)) throw new Error('这家公司的记录刚有更新，请刷新后再保存。')
  if (saved.error) throw saved.error
  return record
}

`+workStorage.slice(saveWorkEnd))
const leadWorkHookFile = join(target,'features/market/useLeadWork.ts')
const leadWorkHook = readFileSync(leadWorkHookFile,'utf8')
const plainWorkPatch = "    save: async (lead: PublicLead, patch: Partial<Omit<LeadWorkRecord, 'companyKey'>>) => {"
if (!leadWorkHook.includes(plainWorkPatch)) throw new Error('Review work update integration')
writeFileSync(leadWorkHookFile, leadWorkHook.replace(plainWorkPatch, `    update: async (lead: PublicLead, update: (current: LeadWorkRecord) => Partial<Omit<LeadWorkRecord, 'companyKey'>>) => {
      await mutate(ownerId => saveLeadWork(ownerId, outreachCompanyKey(lead), update))
    },
${plainWorkPatch}`))

applyDatabaseCopy(target)
applyInquiryIdentity(target)

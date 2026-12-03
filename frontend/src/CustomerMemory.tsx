import { CustomerContact, CustomerCover } from './CustomerCards'
import { businessPerson, contactMailboxes } from './customerOwnership'
import { CustomerOwnership } from './OwnershipPanel'
import { customerIdentity, known } from './customerIdentity'
import { customerActivityForDay, customerFollowupClosed, followupAssessment, customerPlan, latestManualFollowup, effectiveFollowupDate, reminderRows, reminderToday, validDay, type CustomerDayActivity, type CustomerDayFilter, type ReminderRow, type ReminderSnapshot } from './followupModel'
import { followupBrief } from './followupBrief'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from './api'
import type { Customer, Project, Product, Followup, MailActivityItem, MailEmail } from './types'
import './customer-memory.css'

export const chineseStage: Record<string, string> = { New: '新线索', Inquiry: '询盘', Quoted: '已报价', Sample: '寄样中', Negotiation: '谈判中', Won: '已成交', Lost: '已流失', 'New Inquiry': '新询盘', 'Technical Discussion': '技术沟通', Quotation: '报价沟通', 'Sample Payment': '样品付款沟通', 'Sample Payment Pending': '等待样品付款', 'Technical Testing': '技术测试', 'Technical Confirmation': '技术确认', 'Maintain Relationship': '关系维护' }
const countries: Record<string, string> = { 'South Korea': '韩国', 'United States': '美国', India: '印度', Thailand: '泰国', Netherlands: '荷兰', Philippines: '菲律宾', Vietnam: '越南', Indonesia: '印度尼西亚', Brazil: '巴西', Mexico: '墨西哥', Turkey: '土耳其', Germany: '德国', Poland: '波兰', China: '中国' }
export const countryName = (value: string) => countries[value] || value
const glossary: Record<string, string> = { 'Epoxidized Linseed Oil (ELO)': '环氧亚麻油（ELO；CAS 8016-11-3）', ELO: '环氧亚麻油（ELO；CAS 8016-11-3）', ESO: '环氧大豆油（ESO）', 'PHA Fibers': 'PHA 纤维', 'PHA/PLA Biofilament yarn': 'PHA/PLA 生物基长丝纱线', 'PHA filament yarn 75D': 'PHA 长丝纱线 75D', 'PHA latex / emulsion coating': 'PHA 乳液涂层', 'High-barrier compostable bio-plastic resin': '高阻隔可堆肥生物塑料树脂', 'Water-based Barrier Coating': '水性阻隔涂层', 'Food Packaging': '食品包装', 'Paper Cup Barrier Coating': '纸杯阻隔涂层' }
export const readable = (value?: string) => value ? glossary[value] || value : '待补充'
const isDate = (value?: string | null) => Boolean(value && /^\d{4}-\d{2}-\d{2}/.test(value) && Number.isFinite(Date.parse(value)))
const todayText = () => reminderToday()
const brief = (value?: string | null, limit = 76) => {
  const text = (value || '').replace(/\s+/g, ' ').trim()
  if (!text) return '尚未记录'
  if (text.startsWith('邮件自动归档：')) return '已归档邮件，原文可在客户 360 查看。'
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}
const latestFollowup = (customer: Customer, followups: Followup[]) => latestManualFollowup(customer.id, followups)
const latestRecordDate = (customer: Customer, followups: Followup[]) => {
  const followup = latestFollowup(customer, followups)
  return followup && (!isDate(customer.last_contact_date) || followup.date >= customer.last_contact_date!) ? followup.date : customer.last_contact_date || ''
}
const followupTimeLabel = (date?: string | null) => {
  if (!isDate(date) || date === '—') return { text: '未设置跟进日期', tone: 'unset' }
  const gap = Math.round((Date.parse(date!) - Date.parse(todayText())) / 86400000)
  if (gap < 0) return { text: `已逾期 ${Math.abs(gap)} 天 · ${date}`, tone: 'overdue' }
  if (gap === 0) return { text: `今天跟进 · ${date}`, tone: 'today' }
  return { text: `${gap} 天后 · ${date}`, tone: 'upcoming' }
}
const customerSchedule=(customer:Customer)=>customerFollowupClosed(customer)
  ? {text:'跟进已关闭',tone:'closed'}
  : followupTimeLabel(effectiveFollowupDate(customer))
type SummaryProps = { customer: Customer; projects: Project[]; products: Product[]; followups: Followup[]; row?: ReminderRow }
export function MemorySummary({ customer, projects, products, followups, row }: SummaryProps) {
  const latest = latestFollowup(customer, followups)
  const date = latest?.date || customer.last_contact_date
  const validDate = isDate(date)
  const age = validDate ? Math.floor((Date.now() - Date.parse(date)) / 86400000) : null
  const related = projects.filter(item => item.customer_id === customer.id)
  const progress = latest?.content.trim().split('\n')[0] || '尚无实际跟进记录'
  const status = customerFollowupClosed(customer) ? '跟进已关闭' : row ? followupBrief(row, row.latestIncoming, reminderToday()).status : progress
  const stageReview = ['New','Inquiry','New Inquiry'].includes(customer.customer_stage) && /(?:已确认收款|已收款|已寄样|已完成付款)/.test(progress)
  const nextAction = customerPlan(customer,followups).text

  return <section className="customer-memory-summary" aria-label="客户中文速记">
    <CustomerOwnership customer={customer}/><dl>
      {stageReview&&<div><dt>阶段待核对</dt><dd>最近沟通已有付款或寄样进展，请核对当前阶段。</dd></div>}
      <div><dt>关注什么产品</dt><dd>{customerIdentity(customer).product}</dd></div>
      <div><dt>用在哪</dt><dd>{readable(customer.application)}</dd></div>
      <div><dt>当前状态</dt><dd>{status}<small>{validDate ? date.slice(0, 10) : '记录日期待补充'} · {latest ? '客户跟进记录' : '客户档案'}</small></dd></div>
      <div><dt>下一步计划</dt><dd>{nextAction || '尚未记录下一步'}<small>{customerPlan(customer,followups).source}</small>{followupAssessment(customer,followups).dateReview&&<small>跟进日期待核：旧日期后已有人工沟通，请重新核对安排。</small>}<small>跟进日期：{effectiveFollowupDate(customer) || '未设置或已关闭'}</small></dd></div>
    </dl>
    {(age === null || age >= 30) && <p className="memory-age">{age === null ? '进展日期待补充' : `这条记录距今 ${age} 天`}，当前情况需要重新确认。</p>}
    {related.length > 0 && <details className="memory-projects" open={related.length > 1}><summary>分别查看 {related.length} 个项目的产品与进展</summary>{related.map(project => {
      const product = products.find(item => project.product_id ? item.id === project.product_id : Boolean(project.product_code) && item.product_code === project.product_code)
      return <article key={project.id}><b>{product ? `${product.product_code} · ${readable(product.product_name)}` : project.product_code || '产品待关联'}</b><span>{chineseStage[project.stage] || project.stage}</span><p>{readable(project.application)}</p><p>{brief(project.notes, 180)}</p><small>原项目：{project.project_name}</small></article>
    })}</details>}
  </section>
}

type Preferences = Record<string, { alias: string; pinned: boolean }>
const senderNameFromMail = (mail: MailEmail) => mail.sender_name?.trim() || ''
const defaultMemoryName = (customer: Customer, emails: MailEmail[]) => {
  const senderName = emails.filter(mail => mail.customer_id === customer.id && !mail.is_internal_sender).sort((a, b) => (b.received_at || '').localeCompare(a.received_at || '')).map(senderNameFromMail).find(Boolean)
  return `${countryName(customer.country || '地区待确认')} · ${senderName || customer.contact_person?.trim() || '联系人待补充'}`
}
type CustomerFilter = 'all'|'overdue'|'today'|'unset'|'scheduled'|'closed'|'company-review'
const customerFilters: ReadonlyArray<readonly [CustomerFilter, string]> = [
  ['all','全部客户'], ['overdue','待跟进'], ['today','今天'], ['scheduled','已有排期'],
  ['unset','未排期'], ['closed','跟进已关闭'], ['company-review','公司待核'],
]
function matchesFilter(customer: Customer, filter: CustomerFilter) {
  if (filter === 'all') return true
  if (filter === 'scheduled') return !!effectiveFollowupDate(customer)
  if (filter === 'company-review') return !known(customer.company_name) || /^待确认\s*[·.]/.test(customer.company_name)
  return customerSchedule(customer).tone === filter
}

type MemoryCRMProps = {
  actions?: ReactNode
  historical?: ReactNode
  data: ReminderSnapshot
  projects: Project[]
  emails: MailEmail[]
  activity: { date: string; filter: CustomerDayFilter }
  setActivity: (value: MemoryCRMProps['activity']) => void
  mailRevision: number
  open: (customer: Customer) => void
  create: () => void
  addFollowup: (customer: Customer) => void
  refresh: () => Promise<void>
}
const activityFilters: ReadonlyArray<readonly [CustomerDayFilter, string]> = [
  ['all','当天全部'], ['contacted','有联系'], ['progress','有进度更新'],
]

function matchesActivity(activity: CustomerDayActivity | undefined, filter: CustomerDayFilter) {
  if (!activity) return false
  if (filter==='contacted') return activity.contacted
  if (filter==='progress') return activity.progress.length>0
  return activity.contacted || activity.progress.length>0
}

function DayActivitySummary({ activity }: { activity: CustomerDayActivity }) {
  const [latest,...older] = activity.progress
  const [expanded,setExpanded] = useState(false)
  const previewLimit = 120
  const progress = latest?.content.trim() || ''
  const next = latest?.next_action?.trim() || ''
  const canExpand = progress.length>previewLimit || next.length>previewLimit || older.length>0
  const display = (value: string) => expanded || value.length<=previewLimit ? value : value.slice(0,previewLimit).trimEnd()+'…'
  return <section className="crm-day-record" aria-label="当天活动">
    <div className="crm-day-tags">
      {activity.contacted&&<span>有联系</span>}
      {latest&&<span>有进度更新</span>}
    </div>
    {latest ? <>
      <p><b>当天进展</b> {display(progress)}</p>
      <p><b>当天约定</b> {next ? display(next) : '尚未记录'}</p>
    </> : <p>当天有联系记录，尚未记录进度。</p>}
    {expanded&&older.length>0&&<ul>{older.map(record=><li key={record.id}>
        <p>{record.content}</p>
        {record.next_action?.trim()&&<p><b>当天约定</b> {record.next_action}</p>}
    </li>)}</ul>}
    {activity.received+activity.sent>0&&<small>已关联邮件 · 收 {activity.received} 封 · 发 {activity.sent} 封</small>}
    {canExpand&&<button type="button" className="crm-day-expand" aria-expanded={expanded}
      onClick={()=>setExpanded(value=>!value)}>{expanded ? '收起当天记录' : '展开当天记录'}</button>}
  </section>
}

export function MemoryCRM({ data, projects, emails, activity, setActivity, mailRevision, open, create, addFollowup, actions, historical, refresh }: MemoryCRMProps) {
  const { customers, followups } = data
  const rowsByCustomer = useMemo(()=>new Map(reminderRows(data, undefined, true).map(row=>[row.customer.id,row])),[data])
  const storageKey = `zhiwu-customer-memory:${sessionStorage.getItem('zhiwu-account-email') || 'local'}`
  const [preferences, setPreferences] = useState<Preferences>(() => { try { return JSON.parse(localStorage.getItem(storageKey) || '{}') } catch { return {} } })
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [sortBy, setSortBy] = useState<'next' | 'recent' | 'stale'>('next')
  const [page, setPage] = useState(1)
  const [filter,setFilter] = useState<CustomerFilter>('all')
  const [person,setPerson]=useState('all')
  const [country,setCountry]=useState('')
  const [selectedIds,setSelectedIds]=useState<string[]>([])
  const [archiving,setArchiving]=useState(false)
  const [archiveNotice,setArchiveNotice]=useState('')
  const [dayMail,setDayMail] = useState<{date:string; emails:MailActivityItem[]; error:boolean}>()
  const selectedDay = activity.date
  useEffect(()=>{
    if (!validDay(selectedDay)) return
    let current = true
    const end = new Date(selectedDay+'T00:00:00Z')
    end.setUTCDate(end.getUTCDate()+1)
    setDayMail(undefined)
    api.dailyEmailActivity(end.toISOString().slice(0,10),1).then(result=>{
      if (current) setDayMail({date:selectedDay,emails:result.emails,error:false})
    }).catch(()=>{
      if (current) setDayMail({date:selectedDay,emails:[],error:true})
    })
    return ()=>{current=false}
  },[selectedDay,mailRevision])
  const dayResults = dayMail?.date===selectedDay ? dayMail : undefined
  const activities = useMemo(()=>customerActivityForDay(data,selectedDay,dayResults?.emails||[]),[data,selectedDay,dayResults])
  const pageSize = 12
  const save = (id: string, alias: string, pinned: boolean) => {
    const next = { ...preferences, [id]: { alias, pinned } }
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setPreferences(next); setEditing(null); setError('') } catch { setError('浏览器未能保存记忆名，请检查存储空间后重试。') }
  }
  const compare = (a: Customer, b: Customer) => {
    const pinned = Number(Boolean(preferences[b.id]?.pinned)) - Number(Boolean(preferences[a.id]?.pinned))
    if (pinned) return pinned
    const recentA = latestRecordDate(a, followups), recentB = latestRecordDate(b, followups)
    if (sortBy === 'recent') return (recentB || '0000-00-00').localeCompare(recentA || '0000-00-00')
    if (sortBy === 'stale') return (recentA || '0000-00-00').localeCompare(recentB || '0000-00-00')
    const nextA = effectiveFollowupDate(a) || '9999-12-31'
    const nextB = effectiveFollowupDate(b) || '9999-12-31'
    return nextA.localeCompare(nextB) || (recentA || '0000-00-00').localeCompare(recentB || '0000-00-00')
  }
  const countries = [...new Set(customers.map(customer=>customerIdentity(customer).country))].sort((a,b)=>a.localeCompare(b,'zh-CN'))
  const search = query.trim().toLowerCase()
  const matching = customers.filter(customer=>{
    const identity = customerIdentity(customer)
    if ((person!=='all'&&businessPerson(customer)!==person)||(country&&identity.country!==country)) return false
    if (!search) return true
    const related = projects.filter(project=>project.customer_id===customer.id)
    const text = [preferences[customer.id]?.alias,defaultMemoryName(customer,emails),identity.label,
      customer.company_name,customer.contact_person,customer.email,customer.country,readable(customer.application),
      ...contactMailboxes(customer),...related.flatMap(project=>[project.product_code,readable(project.application),project.project_name])]
    return text.join(' ').toLowerCase().includes(search)
  })
  const datedMatching = selectedDay ? matching.filter(customer=>matchesActivity(activities.get(customer.id),activity.filter)) : matching
  const visible = datedMatching.filter(customer=>matchesFilter(customer,filter)).sort(compare)
  const dateCounts = selectedDay ? matching.filter(customer=>matchesFilter(customer,filter)) : []
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageCustomers = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const archiveTargets = filter==='company-review' ? visible.filter(customer=>selectedIds.includes(customer.id)) : []
  function resetPage() {setPage(1);setSelectedIds([])}
  function changeDay(date: string) {
    setActivity({date,filter:'all'})
    setFilter('all')
    resetPage()
  }
  async function archiveSelected() {
    if (!archiveTargets.length || archiving) return
    const names = archiveTargets.map(customer=>customerIdentity(customer).name)
    if (!window.confirm(`归档这 ${names.length} 家客户？可以在「已归档客户」中恢复，原跟进及业务记录会保留。\n${names.join('、')}`)) return
    setArchiving(true)
    setArchiveNotice('')
    const saved = new Set<string>()
    const unconfirmed: string[] = []
    for (const customer of archiveTargets) {
      try {await api.archiveCustomer(customer.id,true);saved.add(customer.id)}
      catch {unconfirmed.push(customerIdentity(customer).name)}
    }
    setSelectedIds(ids=>ids.filter(id=>!saved.has(id)))
    const result = `已归档 ${saved.size} 家。${unconfirmed.length ? `请刷新核对：${unconfirmed.join('、')}。` : ''}`
    try {await refresh();setArchiveNotice(result)}
    catch {setArchiveNotice(result+' 客户列表暂未刷新。')}
    finally {setArchiving(false)}
  }
  return <section className="page memory-crm crm-workspace">
    <div className="crm-heading">
      <div><h1>客户库 <span>{customers.length}</span></h1></div>
      <div className="crm-heading-actions">{actions}<button className="primary" onClick={create}>＋ 新建客户</button></div>
    </div>
    <div className="crm-workbench">
      <div className="crm-controls">
        <nav aria-label="客户跟进筛选" className="crm-filters">
          {customerFilters.map(([id,label])=><button key={id} disabled={archiving} aria-pressed={filter===id} onClick={()=>{setFilter(id);resetPage()}}>
            {label}<span>{datedMatching.filter(customer=>matchesFilter(customer,id)).length}</span>
          </button>)}
        </nav>
        <div className="crm-tools">
          <input type="search" aria-label="搜索客户" value={query} disabled={archiving} onChange={e=>{setQuery(e.target.value);resetPage()}} placeholder="搜索客户、联系人、产品或邮箱"/>
          <select aria-label="国家或地区筛选" value={country} disabled={archiving} onChange={e=>{setCountry(e.target.value);resetPage()}}>
            <option value="">所有国家 / 地区</option>
            {countries.map(name=><option key={name}>{name}</option>)}
          </select>
          <select aria-label="业务归属筛选" value={person} disabled={archiving} onChange={e=>{setPerson(e.target.value);resetPage()}}>
            <option value="all">全部业务归属</option>
            <option value="peter">同事：peter · {customers.filter(c=>businessPerson(c)==='peter').length}</option>
            <option value="zhiwu">Zhiwu · {customers.filter(c=>businessPerson(c)==='zhiwu').length}</option>
            <option value="pending">归属待核实 · {customers.filter(c=>businessPerson(c)==='pending').length}</option>
          </select>
          <select aria-label="客户排序" value={sortBy} disabled={archiving} onChange={e=>{setSortBy(e.target.value as typeof sortBy);setPage(1)}}>
            <option value="next">跟进日期 · 最早优先</option>
            <option value="recent">最近更新 · 最新优先</option>
            <option value="stale">最近更新 · 最久优先</option>
          </select>
        </div>
      </div>
      <section className="crm-activity-controls" aria-label="按日查看客户活动">
        <label>活动日期 <input aria-label="客户活动日期" type="date" value={selectedDay} max={todayText()} disabled={archiving}
          onInput={e=>{const day=e.currentTarget.value;if (!day || (validDay(day)&&day<=todayText())) changeDay(day)}}/></label>
        <button type="button" disabled={archiving||selectedDay===todayText()} onClick={()=>changeDay(todayText())}>查看今日活动</button>
        {selectedDay&&<>
          <button type="button" disabled={archiving} onClick={()=>changeDay('')}>清除日期</button>
          <nav className="crm-filters" aria-label="活动类型">{activityFilters.map(([id,label])=>
            <button key={id} type="button" disabled={archiving} aria-pressed={activity.filter===id} onClick={()=>{setActivity({date:selectedDay,filter:id});resetPage()}}>
              {label}<span>{dateCounts.filter(customer=>matchesActivity(activities.get(customer.id),id)).length}</span>
            </button>)}</nav>
          {!dayResults&&<small role="status">正在补读当天已关联邮件…</small>}
          {dayResults?.error&&<small role="status">当天邮件暂未读到，已显示客户档案和跟进记录。</small>}
        </>}
      </section>
      {filter==='company-review'&&<div className="crm-archive-actions">
        <span>已选择 {archiveTargets.length} 家</span>
        <button type="button" disabled={archiving||!archiveTargets.length} onClick={()=>void archiveSelected()}>{archiving?'正在归档…':'归档所选客户'}</button>
      </div>}
      {archiveNotice&&<p className="crm-feedback" role="status">{archiveNotice}</p>}
    {error&&<p role="alert" className="crm-feedback">{error}</p>}
    <div className="crm-column-head" aria-hidden="true"><span>客户 / 联系人</span><span>产品与阶段</span><span>下一步计划</span><span>跟进安排</span><span>操作</span></div>
    <div className="crm-rows" data-selectable={filter==='company-review' || undefined}>{pageCustomers.map(customer=>{
      const pref=preferences[customer.id],schedule=customerSchedule(customer),row=rowsByCustomer.get(customer.id)
      const latest=row?.latest
      const memoryName=pref?.alias||defaultMemoryName(customer,emails)
      const nextAction=row?.next || ''
      const status=row&&!customerFollowupClosed(customer)?followupBrief(row,row.latestIncoming,reminderToday()).status:schedule.tone==='closed'?'跟进已关闭':''
      const dayActivity = selectedDay ? activities.get(customer.id) : undefined
      return <article className="crm-client-row" key={customer.id}>
        <CustomerCover customer={customer}/>
        {filter==='company-review'&&<label className="customer-card-select">
          <input type="checkbox" disabled={archiving} checked={selectedIds.includes(customer.id)}
            onChange={e=>setSelectedIds(ids=>e.target.checked?[...ids,customer.id]:ids.filter(id=>id!==customer.id))}/>
          选择 {customerIdentity(customer).name}
        </label>}
        <div className="crm-identity"><button className="crm-pin" aria-pressed={!!pref?.pinned} aria-label={`${pref?.pinned?'取消置顶':'置顶'} ${customer.company_name}`} onClick={()=>save(customer.id,pref?.alias||'',!pref?.pinned)}>{pref?.pinned?'★':'☆'}</button><div><button className="crm-company" onClick={()=>open(customer)}>{customerIdentity(customer).label}</button><p>{memoryName}</p></div></div>
        <div className="crm-card-contact"><CustomerContact customer={customer}/></div>
        <div className="crm-product"><span className="crm-stage">{chineseStage[customer.customer_stage]||customer.customer_stage}</span><p title={readable(customer.product_interest)}>{readable(customer.product_interest)}</p></div>
        {dayActivity ? <DayActivitySummary key={selectedDay} activity={dayActivity}/> : <div className="crm-next">{status&&<p>{status}</p>}<p title={nextAction}>下一步 · {nextAction||'尚未安排'}</p>{latest&&<span>最近沟通 · {latest.date.slice(0,10)}</span>}</div>}
        <footer className="crm-card-footer">
          <div className="crm-card-footer-main">
            <div className={`crm-due ${schedule.tone}`}>{dayActivity&&<span>当前排期</span>}<time>{effectiveFollowupDate(customer)||(schedule.tone==='closed'?'—':'未排期')}</time><span>{schedule.tone==='overdue'?schedule.text.split(' · ')[0]:schedule.tone==='today'?'今天跟进':schedule.tone==='unset'?'等待安排':schedule.text.split(' · ')[0]}</span></div>
            <div className="crm-row-actions"><button onClick={()=>addFollowup(customer)}>记进展</button><button aria-label={`修改 ${customer.company_name} 的记忆名`} title="修改记忆名" onClick={()=>setEditing(editing===customer.id?null:customer.id)}>···</button></div>
          </div>
          {editing===customer.id&&<form className="crm-alias-editor" onSubmit={e=>{e.preventDefault();save(customer.id,String(new FormData(e.currentTarget).get('alias')||'').trim(),!!pref?.pinned)}}><label>显示记忆名<input name="alias" aria-label="显示记忆名" maxLength={60} defaultValue={memoryName}/></label><button type="submit">保存</button>{pref?.alias&&<button type="button" onClick={()=>save(customer.id,'',!!pref?.pinned)}>恢复默认</button>}<button type="button" onClick={()=>setEditing(null)}>取消</button></form>}
        </footer>
      </article>
    })}</div>
    {!visible.length&&<div className="crm-empty"><h2>{selectedDay ? '这一天暂无符合筛选的客户活动' : '没有符合条件的客户'}</h2><button onClick={()=>{changeDay('');setQuery('');setPerson('all');setCountry('')}}>显示全部客户</button></div>}
    <footer className="crm-list-footer"><span>当前筛选 {visible.length} 位 · 第 {currentPage} / {totalPages} 页</span><nav aria-label="客户分页"><button disabled={currentPage===1} onClick={()=>setPage(Math.max(1,currentPage-1))}>← 上一页</button><button disabled={currentPage===totalPages} onClick={()=>setPage(Math.min(totalPages,currentPage+1))}>下一页 →</button></nav></footer>
    </div><p className="crm-source-note">下一步优先显示最新实际沟通的约定（按沟通日期，同日按录入时间）。补录旧记录不会覆盖新进展。占位日期不计提醒。</p>
    {historical}
  </section>
}

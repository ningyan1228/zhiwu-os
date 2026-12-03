import { useState } from 'react'
import { ArrowUpRight, CalendarDays } from 'lucide-react'
import { customerIdentity, known } from './customerIdentity'
import { contactMailboxes, primaryContactMailbox } from './customerOwnership'
import { staffIdentity, staffLabel } from './mailIdentity'
import { customerFollowupClosed, effectiveFollowupDate, reminderRows, type ReminderRow, type ReminderSnapshot } from './followupModel'
import { followupBrief } from './followupBrief'
import { api } from './api'
import type { Customer } from './types'
import './CustomerWorkspace.css'

export function CustomerContact({ customer }: { customer: Customer }) {
  const identity = customerIdentity(customer)
  const primary = primaryContactMailbox(customer)
  const mailboxes = contactMailboxes(customer)
  const methods = [known(customer.email), known(customer.whatsapp) && `WhatsApp ${customer.whatsapp}`, known(customer.wechat) && `微信 ${customer.wechat}`].filter(Boolean)
  return <dl className="customer-contact">
    <div><dt>联系人</dt><dd>{identity.contact || known(customer.contact_person) || customer.email?.split('@')[0] || '待补充'}</dd></div>
    <div><dt>我方邮箱</dt><dd>{mailboxes.length ? mailboxes.map(email => <span key={email}>{email} · {staffLabel(staffIdentity(email))}{email === primary ? '（主联系）' : ''}</span>) : '待核实'}</dd></div>
    <div><dt>客户联系</dt><dd>{methods.length ? methods.map(method => <span key={method}>{method}</span>) : '待补充'}</dd></div>
  </dl>
}

export function CustomerCover({ customer }: { customer: Customer }) {
  const identity = customerIdentity(customer)
  const coverDirectory = `${import.meta.env.BASE_URL}material-covers/`
  const family = coverFamily(identity.product)
  return <div className="customer-card-cover">
    <img src={`${coverDirectory}${family}.jpg`} alt="" loading="lazy" decoding="async"
      onError={({currentTarget})=>{
        const fallback = coverDirectory + 'general.jpg'
        if (currentTarget.getAttribute('src') !== fallback) currentTarget.src = fallback
      }}/>
    <span>{identity.country}</span>
    <small>{family === 'general' ? '通用示意图' : '材料示意图'}</small>
  </div>
}

function coverFamily(product: string) {
  if (/亚麻油|linseed|\bELO\b/i.test(product)) return 'linseed'
  if (/钛白|二氧化钛|titanium dioxide|\bTYR[- ]?\d/i.test(product)) return 'pigment'
  if (/肥料|包膜肥|fertili[sz]er|coated urea/i.test(product)) return 'granules'
  if (/\b(?:PHA|PLA|P34HB|PHBV|PHB)\b|聚乳酸|聚羟基脂肪酸/i.test(product)) return 'biopolymer'
  if (/\b(?:CPP|CPO|MCPP)\b|聚烯烃|氯化聚丙烯|\bNL[- ]?(?:200[- ]?25|8260|H[- ]?860|W[- ]?1201)\b/i.test(product)) return 'polyolefin'
  if (/农药|制剂|杀菌剂|除草剂|pesticide|agrochemical|formulation/i.test(product)) return 'formulations'
  return 'general'
}

export function CustomerCard({ row, open }: { row: ReminderRow; open: (customer: Customer) => void }) {
  const { customer } = row
  const identity = customerIdentity(customer)
  const brief = followupBrief(row)
  const date = effectiveFollowupDate(customer)
  return <article className="customer-gallery-card">
    <CustomerCover customer={customer}/>
    <div className="customer-gallery-content">
      <h2><button onClick={() => open(customer)}>{identity.name}</button></h2>
      <p className="customer-card-product">{known(identity.product) || '产品待定'}</p>
      <p>{customerFollowupClosed(customer) ? '跟进已关闭' : brief.status}</p>
      <p><strong>下一步</strong> {row.next || '尚未记录'}</p>
      <CustomerContact customer={customer}/>
      <footer>
        <button onClick={() => open(customer)}>查看客户档案 <ArrowUpRight size={15}/></button>
        <span><CalendarDays size={15}/>{date || (customerFollowupClosed(customer) ? '已关闭' : '未排期')}</span>
      </footer>
    </div>
  </article>
}

export function CustomerLedger({ data, open, refresh, historical }: { data: ReminderSnapshot; open: (customer: Customer) => void; refresh: () => Promise<void>; historical?: React.ReactNode }) {
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('')
  const [mode, setMode] = useState('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const rows = reminderRows(data, undefined, true)
  const countries = [...new Set(rows.map(row => customerIdentity(row.customer).country))].sort((a,b) => a.localeCompare(b,'zh-CN'))
  const filtered = rows.filter(row => {
    const id = customerIdentity(row.customer)
    return (!country || id.country === country)
      && (mode !== 'pending' || !known(row.customer.company_name) || /^待确认\s*[·.]/.test(row.customer.company_name))
      && (mode !== 'scheduled' || !!effectiveFollowupDate(row.customer))
      && (mode !== 'closed' || customerFollowupClosed(row.customer))
      && [id.label,id.contact,row.customer.email,...contactMailboxes(row.customer)].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / 12))
  const currentPage = Math.min(page, pageCount)
  async function archiveSelected() {
    const targets = filtered.filter(row => selected.includes(row.customer.id))
    if (busy || !targets.length || !confirm(`归档这 ${targets.length} 家客户？可以在「已归档客户」中恢复，原跟进及业务记录会保留。\n${targets.map(row => customerIdentity(row.customer).name).join('、')}`)) return
    setBusy(true)
    const done: string[] = []
    const failed: string[] = []
    for (const {customer} of targets) {
      try { await api.archiveCustomer(customer.id,true); done.push(customer.id) }
      catch { failed.push(customerIdentity(customer).name) }
    }
    setSelected(ids => ids.filter(id => !done.includes(id)))
    try { await refresh(); setNotice(`已归档 ${done.length} 家${failed.length ? `。请刷新核对：${failed.join('、')}` : ''}`) }
    catch { setNotice(`已归档 ${done.length} 家。请刷新核对结果。`) }
    finally { setBusy(false) }
  }
  return <section className="customer-workspace page customer-ledger">
    <h1>团队台账</h1>
    <p className="customer-muted">{rows.length} 家客户 · {countries.length} 个国家 / 地区</p>
    <div className="customer-toolbar">
      <input type="search" aria-label="搜索台账" placeholder="搜索公司、联系人、产品或邮箱" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/>
      <select aria-label="国家或地区" value={country} onChange={e=>{setCountry(e.target.value);setPage(1)}}><option value="">所有国家 / 地区</option>{countries.map(name=><option key={name}>{name}</option>)}</select>
      <select aria-label="台账筛选" value={mode} onChange={e=>{setMode(e.target.value);setSelected([]);setPage(1)}}><option value="all">全部客户</option><option value="scheduled">已有排期</option><option value="pending">公司待核</option><option value="closed">已关闭跟进</option></select>
      {mode==='pending'&&<button disabled={busy||!filtered.some(row=>selected.includes(row.customer.id))} onClick={()=>void archiveSelected()}>归档所选客户</button>}
    </div>
    {notice&&<p role="status">{notice}</p>}
    <p className="customer-muted">{filtered.length} 家符合条件</p>
    <div className="customer-gallery">{filtered.slice((currentPage-1)*12,currentPage*12).map(row=><div key={row.customer.id}>
      {mode==='pending'&&<label className="customer-card-select"><input type="checkbox" disabled={busy} checked={selected.includes(row.customer.id)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,row.customer.id]:ids.filter(id=>id!==row.customer.id))}/> 选择 {customerIdentity(row.customer).name}</label>}
      <CustomerCard row={row} open={open}/>
    </div>)}</div>
    {filtered.length===0&&<p>没有符合条件的客户。</p>}
    {pageCount>1&&<nav className="customer-pagination" aria-label="台账分页"><button disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>上一页</button><span>{currentPage} / {pageCount}</span><button disabled={currentPage===pageCount} onClick={()=>setPage(currentPage+1)}>下一页</button></nav>}
    {historical}
  </section>
}

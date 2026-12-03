import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Mail, RefreshCw } from 'lucide-react'
import { api } from './api'
import { CustomerContact } from './CustomerCards'
import { customerIdentity } from './customerIdentity'
import { followupBrief } from './followupBrief'
import { customerFollowupClosed, reminderToday, type ReminderRow } from './followupModel'
import type { Customer, MailActivityDay, MailActivityItem } from './types'
import './DailyMailView.css'

const dayFormat = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
const timeFormat = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const dateLabel = (value: string) => value.replaceAll('-','.')
const directions = {received:'客户来信',sent:'我方发出',unverified:'方向待核'}
const shiftDate = (value: string, days: number) => {
  const date = new Date(value+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+days)
  return date.toISOString().slice(0,10)
}

function tally(emails: MailActivityItem[]) {
  return {
    customers: new Set(emails.flatMap(email=>email.customer_id?[email.customer_id]:[])).size,
    received: emails.filter(email=>email.direction==='received').length,
    sent: emails.filter(email=>email.direction==='sent').length,
    unknown: emails.filter(email=>email.direction==='unverified').length,
    unlinked: emails.filter(email=>!email.customer_id).length,
  }
}

type Props = {
  customers: Customer[]
  reminders: ReminderRow[]
  revision: number
  openCustomer: (customer:Customer)=>void
  openEmail: (id:string)=>Promise<void>
}

export function DailyMailView({customers,reminders,revision,openCustomer,openEmail}: Props) {
  const [before,setBefore] = useState<string>()
  const [selected,setSelected] = useState(reminderToday)
  const [data,setData] = useState<MailActivityDay|null>(null)
  const [retry,setRetry] = useState(0)
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [opening,setOpening] = useState('')
  const [openError,setOpenError] = useState('')
  const [showUnlinked,setShowUnlinked] = useState(false)
  const pageDays = 14
  useEffect(()=>{
    let current = true
    setLoading(true)
    setError('')
    setOpenError('')
    api.dailyEmailActivity(before,pageDays).then(value=>{
      if(!current) return
      setData(value)
      setSelected(day=>day<value.from_date||day>=value.before ? shiftDate(value.before,-1) : day)
    }).catch(reason=>{
      if(current)setError(reason instanceof Error?reason.message:'按日往来暂时无法读取。')
    }).finally(()=>{if(current)setLoading(false)})
    return ()=>{current=false}
  },[before,retry,revision])

  const customersById = useMemo(()=>new Map(customers.map(customer=>[customer.id,customer])),[customers])
  const remindersById = useMemo(()=>new Map(reminders.map(row=>[row.customer.id,row])),[reminders])
  const byDay = useMemo(()=>{
    const rows = new Map<string,MailActivityItem[]>()
    for (const email of data?.emails || []) {
      if (!Number.isFinite(Date.parse(email.received_at))) continue
      const day = dayFormat.format(new Date(email.received_at))
      const previous = rows.get(day)
      if (previous) previous.push(email)
      else rows.set(day,[email])
    }
    return rows
  },[data])
  const dates = data ? Array.from({length:pageDays},(_,index)=>shiftDate(data.before,-1-index)) : []
  const daily = byDay.get(selected) || []
  const groups = new Map<string, MailActivityItem[]>()
  for(const email of daily) {
    const key = email.customer_id || ''
    const group = groups.get(key)
    if (group)group.push(email)
    else groups.set(key,[email])
  }
  const counts = tally(daily)
  const currentPage = !!data && data.before===shiftDate(data.today,1)

  async function showEmail(id:string) {
    if (opening) return
    setOpenError('')
    setOpening(id)
    try {await openEmail(id)}
    catch(reason) {setOpenError(reason instanceof Error?reason.message:'无法打开原邮件。')}
    finally {setOpening('')}
  }
  function subjects(emails:MailActivityItem[]) {
    return <ul className="mail-day-subjects">{emails.map(email=><li key={email.id}>
      <time>{timeFormat.format(new Date(email.received_at))}</time>
      <span className={`mail-day-direction ${email.direction}`}>{directions[email.direction]}</span>
      <button disabled={!!opening} onClick={()=>void showEmail(email.id)}>{opening===email.id?'正在打开…':email.subject||'（无主题）'}</button>
    </li>)}</ul>
  }
  const sources = Object.entries(data?.sources||{})
  return <section className="page daily-mail-view">
    <div className="daily-mail-heading"><div><h1>按日往来</h1><p>按北京时间查看邮件，进度取客户最新跟进。</p></div>
      <button className="secondary" disabled={loading} onClick={()=>setRetry(n=>n+1)}><RefreshCw size={16}/> 刷新</button>
    </div>
    {error&&<p role="alert" className="daily-mail-notice">{error}{data?' 当前显示上次读到的邮件。':''}</p>}
    {loading&&<p role="status">正在读取邮件往来…</p>}
    {data&&<>
      <details className="daily-mail-coverage">
        <summary>同步范围 · {data.sent_supported ? '查看各文件夹进度' : '已发送同步待接入'}</summary>
        <p>按当前账号的邮箱权限读取。仅从「已发送」文件夹核实的邮件计入发件。</p>
        {data.sync_at&&<p>最近同步 {new Date(data.sync_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}</p>}
        {sources.map(([address,folders])=><p key={address}><b>{address}</b> · {Object.entries(folders).map(([kind,info])=>`${kind==='sent'?'已发送':'收件'} ${info.status==='ready' ? info.checkpoint?.history_complete?'已读取':'历史同步中' : '待核对'}`).join(' · ')}</p>)}
      </details>
      {!data.sent_supported&&<p className="daily-mail-notice">当前可查看已同步的收件和待核邮件。已发送接入完成后会显示已核实的发件数。</p>}
      <div className="daily-mail-layout">
        <aside className="daily-mail-days" aria-label="往来日期">
          <div className="daily-mail-paging">
            <button disabled={loading} aria-label="查看更早日期" onClick={()=>setBefore(data.from_date)}><ChevronLeft size={18}/></button>
            <button disabled={loading} onClick={()=>{setBefore(undefined);setSelected(data.today)}}>今天</button>
            <button disabled={loading||currentPage} aria-label="查看较新日期" onClick={()=>{const next=shiftDate(data.before,pageDays);setBefore(next>=shiftDate(data.today,1)?undefined:next)}}><ChevronRight size={18}/></button>
          </div>
          {dates.map(day=>{
            const count = tally(byDay.get(day)||[])
            return <button key={day} className="daily-mail-day" aria-pressed={selected===day} onClick={()=>{setSelected(day);setShowUnlinked(false);setOpenError('')}}>
              <b>{dateLabel(day)}{day===data.today?' · 今天':''}</b>
              <small>{count.customers} 家 · 收 {count.received} · 发 {count.sent}{count.unknown? ` · 待核 ${count.unknown}`:''}</small>
            </button>
          })}
        </aside>
        <div className="daily-mail-summary">
          <div className="daily-mail-summary-head">
            <div><h2>{dateLabel(selected)}</h2><p>{counts.customers} 家客户 · 收 {counts.received} 封 · 发 {counts.sent} 封{counts.unknown?` · 方向待核 ${counts.unknown} 封`:''}</p></div>
            <button className="secondary" aria-pressed={showUnlinked} onClick={()=>setShowUnlinked(value=>!value)}>未关联 {counts.unlinked}</button>
          </div>
          {openError&&<p role="alert">{openError}</p>}
          {daily.length===0&&<p className="daily-mail-empty"><Mail size={19}/> 这一天暂无已同步的邮件。</p>}
          {showUnlinked&&daily.length>0&&counts.unlinked===0&&<p>这一天暂无未关联邮件。</p>}
          {[...groups].filter(([id])=>!showUnlinked||!id).map(([id,emails])=>{
            const customer = customersById.get(id)
            const row = remindersById.get(id)
            const own = [...new Set(emails.flatMap(email=>email.contact_mailboxes))]
            const breakdown = tally(emails)
            const brief = row ? followupBrief(row,row.latestIncoming,reminderToday()) : null
            return <article key={id||'unlinked'} className="daily-mail-customer">
              <div className="daily-mail-customer-head">
                <h3>{customer ? <button onClick={()=>openCustomer(customer)}>{customerIdentity(customer).label} ↗</button> : id?'客户已归档或不可见':'未关联邮件'}</h3>
                <small>收 {breakdown.received} · 发 {breakdown.sent}{breakdown.unknown?` · 待核 ${breakdown.unknown}`:''}</small>
              </div>
              {customer&&<CustomerContact customer={customer} mailboxes={own}/>}
              {!id&&<p>打开原邮件，使用「确认对应客户」关联已有档案。</p>}
              {customer&&<p className="daily-mail-progress"><b>最新跟进</b> {customerFollowupClosed(customer)?'跟进已关闭':row?.latest?`${brief?.status} · 下一步 ${brief?.action}`:'尚无实际跟进记录'}</p>}
              {subjects(emails)}
            </article>
          })}
        </div>
      </div>
    </>}
  </section>
}

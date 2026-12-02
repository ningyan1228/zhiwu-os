
import {useState} from 'react'
import {FollowupBoard} from './FollowupBoard'
import {reminderToday,validDay,type ReminderRow,type ReminderSnapshot} from './followupModel'
import type {Customer,MailEmail,Task,TradeCommitment} from './types'
import './ReminderCalendar.css'
import { customerIdentity } from './customerIdentity'
import { followupBrief } from './followupBrief'
import { FollowupLines } from './FollowupLines'
type Props={rows:ReminderRow[];data:ReminderSnapshot;tasks:Task[];commitments:TradeCommitment[];extraStatus:string;openCustomer:(c:Customer)=>void;openEmail:(e:MailEmail)=>void;refresh:()=>Promise<void>;createTask:(date:string)=>void;editTask:(task:Task)=>void;openCommitments:()=>void;openTasks:()=>void}
type CalendarEvent = { id: string; date: string; kind: string; title: string; detail: string; status: string; review: boolean; done: boolean; brief?: ReturnType<typeof followupBrief>; edit?: () => void; run: () => void }
export function ReminderCalendar({rows,data,tasks,commitments,extraStatus,openCustomer,openEmail,refresh,createTask,editTask,openCommitments,openTasks}:Props){
 const today=reminderToday(),[month,setMonth]=useState(today.slice(0,7)),[day,setDay]=useState(today),[mode,setMode]=useState('月历'),[filter,setFilter]=useState('全部'),[query,setQuery]=useState(''),[review,setReview]=useState(false),[completed,setCompleted]=useState(false),[process,setProcess]=useState<string|null>(null)
 const pick=(date:string)=>{setDay(date);setMonth(date.slice(0,7))}
 const move=(n:number)=>{const d=new Date(month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);pick(d.toISOString().slice(0,10))}
 const findCustomer = (id?: string | null) => data.customers.find(c => c.id===id)
 const events: CalendarEvent[] = [
  ...rows.filter(r=>validDay(r.date)&&!r.customer.followup_closed).map(r=>{
   const brief=followupBrief(r,data.latest_incoming?.[r.customer.id],today)
   return {id:'f-'+r.customer.id,date:r.date!,kind:'客户跟进',title:brief.label,detail:brief.action,status:r.status,review:r.dateReview,done:false,brief,edit:()=>setProcess(r.customer.id),run:()=>openCustomer(r.customer)}
  }),
  ...(extraStatus==='ready'?tasks.filter(t=>validDay(t.task_date)).map(t=>{
   const customer=findCustomer(t.customer_id)
   return {id:'t-'+t.id,date:t.task_date,kind:'工作任务',title:customer?customerIdentity(customer).label:t.title,detail:customer?[t.title,t.description].filter(Boolean).join(' · '):t.description||t.category,status:t.status==='Completed'?'已完成':'待处理',review:false,done:t.status==='Completed',run:()=>editTask(t)}
  }):[]),
  ...(extraStatus==='ready'?commitments.filter(c=>validDay(c.due_date)).map(c=>{
   const customer=findCustomer(c.customer_id)
   return {id:'c-'+c.id,date:c.due_date!,kind:'承诺交付',title:customer?customerIdentity(customer).label:c.title,detail:[c.title,c.next_action].filter(Boolean).join(' · '),status:c.status,review:false,done:c.status==='已兑现',run:openCommitments}
  }):[]),
 ]
 const visible=events.filter(e=>(filter==='全部'||e.kind===filter)&&(!e.review||review)&&(!e.done||completed)&&(e.title+' '+e.detail).toLowerCase().includes(query.toLowerCase()))
 const monthly=visible.filter(e=>e.date.startsWith(month)).sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind)),selected=visible.filter(e=>e.date===day)
 const first=new Date(month+'-01T12:00:00Z'),offset=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate(),cells=Math.ceil((offset+days)/7)*7
 const dates=Array.from({length:cells},(_,i)=>{const d=new Date(first);d.setUTCDate(1-offset+i);return d.toISOString().slice(0,10)})
 const card=(e:CalendarEvent)=>e.brief
  ? <article key={e.id} className="wc-event wc-followup-event"><button type="button" className="followup-identity" onClick={e.run}><strong>{e.title}</strong></button><FollowupLines brief={e.brief}/><button type="button" onClick={e.edit}>编辑安排 · {e.status}</button></article>
  : <button key={e.id} className="wc-event" onClick={e.run}><span className={'wc-type '+(e.kind==='工作任务'?'task':'promise')}>{e.kind}</span><strong>{e.title}</strong><p>{e.detail||'尚未填写事项说明'}</p><small>{e.status} · {e.kind==='工作任务'?'编辑任务':'打开承诺台账'} →</small></button>
 return <section className="page work-calendar"><header className="wc-heading"><div><small>WORK PLANNER / 北京时间</small><h1>工作日历</h1><p>把客户跟进、工作任务和交付安排放在同一张日历。</p></div><button className="primary" onClick={()=>createTask(day)}>＋ 安排任务</button></header>
 <div className="wc-stats"><div><b>{monthly.length}</b><span>本月日程 · 当前筛选</span></div><div><b>{new Set(monthly.map(e=>e.date)).size}</b><span>有安排的日期</span></div><button onClick={openTasks}><b>{rows.filter(r=>r.dateReview).length}</b><span>跟进日期待核 · 前往处理 ↗</span></button><button onClick={openTasks}><b>{rows.filter(r=>!r.date).length}</b><span>待安排跟进 · 我的待办 ↗</span></button></div>
 {extraStatus!=='ready'&&<p role="status" className="wc-notice">{extraStatus==='error'?'任务和承诺读取未完成':'任务和承诺正在加载'}，当前先显示客户跟进，数量尚不包含这两类。</p>}
 <div className="wc-toolbar"><div><button aria-label="上个月" onClick={()=>move(-1)}>‹</button><input aria-label="选择月份" type="month" value={month} onChange={e=>{if(e.target.value)pick(e.target.value+'-01')}}/><button aria-label="下个月" onClick={()=>move(1)}>›</button><button onClick={()=>pick(today)}>今天</button></div><div>{['月历','日程'].map(v=><button key={v} aria-pressed={mode===v} onClick={()=>setMode(v)}>{v}</button>)}</div></div>
 <div className="wc-filters">{['全部','客户跟进','工作任务','承诺交付'].map(v=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{v}</button>)}<input aria-label="搜索日程" placeholder="搜索客户、任务或交付事项" value={query} onChange={e=>setQuery(e.target.value)}/><label><input type="checkbox" checked={review} onChange={e=>setReview(e.target.checked)}/> 日期待核</label><label><input type="checkbox" checked={completed} onChange={e=>setCompleted(e.target.checked)}/> 已完成</label></div>
 <div className="wc-layout"><div className="wc-main">{mode==='月历'?<><div className="wc-week">{['周一','周二','周三','周四','周五','周六','周日'].map(s=><span key={s}>{s}</span>)}</div><div className="wc-grid" style={{gridTemplateRows:`repeat(${cells/7},minmax(0,1fr))`}}>{dates.map((date,i)=>{const found=visible.filter(e=>e.date===date);return <button key={date} aria-label={`${date}，${found.length}项日程`} aria-pressed={day===date} className={`wc-day ${date.startsWith(month)?'':'outside'} ${date===today?'today':''} ${i%7>4?'weekend':''}`} onClick={()=>pick(date)}><time>{Number(date.slice(-2))}{date===today&&<em>今天</em>}</time>{found.slice(0,2).map(e=><span className={e.review?'review':''} key={e.id}>{e.kind==='客户跟进'?'●':e.kind==='工作任务'?'▪':'◆'} {e.title}</span>)}{found.length>2&&<small>另 {found.length-2} 项</small>}</button>})}</div></>:<div className="wc-agenda">{Array.from(new Set(monthly.map(e=>e.date))).map(date=><section key={date}><button className="wc-date-heading" onClick={()=>pick(date)}>{date} · {new Date(date+'T12:00:00Z').toLocaleDateString('zh-CN',{weekday:'long',timeZone:'Asia/Shanghai'})}</button>{monthly.filter(e=>e.date===date).map(card)}</section>)}{!monthly.length&&<p className="wc-empty">本月没有符合筛选条件的日程。可切换月份，或安排新的工作任务。</p>}</div>}</div>
 <aside className="wc-detail"><small>当日安排</small><h2>{day}</h2><p>{selected.length} 项 · 点击事项查看或处理</p>{selected.map(card)}{!selected.length&&<div className="wc-empty">这一天暂无符合筛选条件的安排。<br/>留出时间处理报价、样品或客户沟通。</div>}<button onClick={()=>createTask(day)}>＋ 为这一天安排任务</button></aside></div>
 <details className="wc-note"><summary>日历统计说明</summary><p>仅展示已保存的明确日期；待定、占位日期及已关闭跟进不进入日期格。日期待核默认隐藏，开启后保留在原日期；不同来源事项分别计数，不代表独立客户数。不会自动改期或推断完成。</p></details>
 {process&&<div className="wc-overlay" role="dialog" aria-modal="true" aria-label="处理日历跟进"><div className="wc-dialog"><button className="wc-close" onClick={()=>setProcess(null)}>关闭 ×</button><FollowupBoard rows={rows.filter(r=>r.customer.id===process)} data={data} openCustomer={c=>{setProcess(null);openCustomer(c)}} openEmail={e=>{setProcess(null);openEmail(e)}} refresh={refresh}/></div></div>}
 </section>
}

import { CustomerContact } from './CustomerCards'
import { contactMailboxes } from './customerOwnership'
import { staffIdentity } from './mailIdentity'
import { ownershipSummary } from './customerOwnership'
import {useState,type FormEvent,type ReactNode} from 'react'
import {CalendarDays, ClipboardList, RefreshCw, ArrowUpRight, Check, Search, ChevronLeft, ChevronRight, BriefcaseBusiness} from 'lucide-react'
import './MyTasks.css'
import {api} from './api'
import type {Customer,MailEmail,Project} from './types'
import {customerFollowupClosed,reminderRows,reminderToday,type ReminderRow,type ReminderSnapshot} from './followupModel'
import './FollowupBoard.css'
import { customerIdentity } from './customerIdentity'
import { encodeFollowupReason, followupBrief, parseFollowupReason } from './followupBrief'
import { FollowupLines } from './FollowupLines'
const reasons=['新回信待回复','承诺待兑现','等客户反馈','定期回访','其他']
type FollowupAction='reschedule'|'complete'
function reasonOf(raw?:string|null) {
 const {reason}=parseFollowupReason(raw)
 const tag=reasons.find(r=>reason.startsWith('【'+r+'】'))
 return {tag:tag||'未分类',text:tag?reason.slice(tag.length+2):reason}
}
export function FollowupBoard({rows,data,openCustomer,openEmail,refresh,refreshTasks,reminderUnavailable,initialFilter='全部',projects=[],openProject,history,createTask,pendingCount,editor,closeEditor}:{rows:ReminderRow[];data:ReminderSnapshot;openCustomer:(c:Customer)=>void;openEmail:(e:MailEmail)=>void;refresh:(reportFailure?:boolean)=>Promise<void>;refreshTasks?:()=>Promise<string[]>;reminderUnavailable?:boolean;initialFilter?:string;projects?:Project[];openProject?:(p:Project)=>void;history?:ReactNode;pendingCount?:number;createTask?:(date:string)=>void;editor?:{row:ReminderRow;action:FollowupAction};closeEditor?:()=>void}){
 const [filter,setFilter]=useState(initialFilter),[query,setQuery]=useState(''),[edit,setEdit]=useState<{row:ReminderRow;action:FollowupAction}|null>(editor||null),[closed,setClosed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [refreshing,setRefreshing]=useState(false)
 const [refreshResult,setRefreshResult]=useState<{failed:string[];time:string}|null>(null)
 const [saveNotice,setSaveNotice]=useState<{text:string;error?:boolean}|null>(null)
 const failedSections=refreshResult?.failed.length?refreshResult.failed:reminderUnavailable?['客户跟进']:[]
 const refreshMessage=refreshing?'正在读取最新待办…':failedSections.length
   ? `${failedSections.join('、')}刷新失败，暂显示上次读取的数据。`
   : refreshResult?`已刷新 · ${refreshResult.time}`:''
 const refreshList=async()=>{
   setSaveNotice(null)
   if(!refreshTasks){await refresh();return}
   if(refreshing)return
   setRefreshing(true)
   try {
     const failed=await refreshTasks()
     const time=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date())
     setRefreshResult({failed,time})
   } catch {
     setRefreshResult({failed:['待办页面'],time:''})
   } finally {
     setRefreshing(false)
   }
 }
 const [selectedDate,setSelectedDate]=useState('')
 const [reasonFilter,setReasonFilter]=useState('全部事由')
 const today=reminderToday()
 const present=(r:ReminderRow)=>followupBrief(r,data.latest_incoming?.[r.customer.id],today)
 const [mailboxFilter,setMailboxFilter]=useState('all')
 const shown=rows.filter(r=>{
   const identity=customerIdentity(r.customer)
   const searchable=[identity.label,identity.contact,r.customer.email,ownershipSummary(r.customer),...contactMailboxes(r.customer)].join(' ').toLowerCase()
   return (mailboxFilter==='all'||contactMailboxes(r.customer).some(email=>staffIdentity(email)===mailboxFilter))
     && (reasonFilter==='全部事由'||reasonOf(r.customer.followup_reason).tag===reasonFilter)
     && (filter==='全部'||(filter==='跟进日期待核'?r.dateReview:r.status===filter))
     && searchable.includes(query.trim().toLowerCase())
     && (!selectedDate||r.date===selectedDate)
 })
 const [weekOffset,setWeekOffset]=useState(0)
 const week=Array.from({length:7},(_,i)=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+weekOffset*7+i);return d.toISOString().slice(0,10)})
 const day=selectedDate||today
 const agenda=rows.filter(r=>r.date===day)
 const placeholder=(text:string)=>/^(?:待核对当前进展和责任方|待核实|占位)[。\s]*$/.test(text.trim())
 const isActionable=(r:ReminderRow)=>!!r.next&&!placeholder(r.next)&&!placeholder(r.latest?.content||'')
 const isUrgent=(r:ReminderRow)=>isActionable(r)&&r.days!==null&&r.days<=0
 const isSoon=(r:ReminderRow)=>isActionable(r)&&r.days!==null&&r.days>0&&r.days<=7
 const groups=[
   {name:'优先处理',tone:'urgent',match:isUrgent},
   {name:'即将跟进',tone:'soon',match:isSoon},
   {name:'其他',tone:'later',match:(r:ReminderRow)=>!isUrgent(r)&&!isSoon(r)},
 ]

 const [more,setMore]=useState(false)
 const [choosing,setChoosing]=useState(false)
 const [scheduleDate,setScheduleDate]=useState('')
 const schedule=()=>{setScheduleDate(day);setChoosing(true)}
 const start=(row:ReminderRow,action:FollowupAction)=>{
   setScheduleDate('')
   setEdit({row,action})
   setClosed(false)
   setError('')
   setSaveNotice(null)
 }
 const dismissEditor=()=>{setEdit(null);closeEditor?.()}
 const saveFollowup=async(event:FormEvent<HTMLFormElement>)=>{
   event.preventDefault()
   if(!edit||busy)return
   const customer=edit.row.customer
   const form=new FormData(event.currentTarget)
   const value=(key:string)=>String(form.get(key)||'').trim()
   const content=value('content')
   const next=value('next')
   const communicationDate=value('communicationDate')
   const side=value('side')
   const recordProgress=edit.action==='complete'
   const tag=value('reasonTag')
   const reason=encodeFollowupReason((tag?'【'+tag+'】':'')+value('reason'),{
     side:side==='us'||side==='customer'?side:undefined,
     status:value('statusSummary')||(recordProgress?content.split('\n')[0].slice(0,160):''),
     recordDate:recordProgress?communicationDate:edit.row.latest?.date,
     waitingSince:value('waitingSince'),
     incomingDate:value('incomingDate'),
   })
   setError('')
   if(recordProgress&&(!content||(!closed&&!next))){
     setError('请填写本次沟通结果。继续跟进时还需填写下一步行动。')
     return
   }
   setBusy(true)
   try {
     if(recordProgress&&edit.row.latest&&communicationDate<edit.row.latest.date){
       if(closed)throw Error('这条沟通早于当前进展。请取消关闭，再作为历史记录保存。')
       await api.createFollowup({customer_id:customer.id,date:communicationDate,content,next_action:next,status:'Done'})
       setEdit(null)
       setSaveNotice({text:'已补录历史沟通，当前跟进日期和计划已保留。'})
       await refresh();closeEditor?.()
       return
     }
     await api.saveReminder({
       p_customer:customer.id,
       p_expected:{
         date:customer.next_followup_date&&customer.next_followup_date!=='—'?customer.next_followup_date:null,
         closed:!!customer.followup_closed,
         reason:customer.followup_reason||null,
         source:customer.followup_source||null,
         placeholder:!!customer.followup_date_placeholder,
         revision:customer.followup_revision||0,
         next_action:customer.next_action??null,
       },
       p_action:edit.action,
       p_date:closed?null:value('date')||null,
       p_closed:closed,
       p_reason:reason,
       p_source:value('source')||'未注明',
       p_content:content,
       p_next_action:next,
       p_communication_date:communicationDate||null,
     })
     setEdit(null)
     setSaveNotice({text:'已保存，正在更新列表…'})
     try {
       await refresh(true);closeEditor?.()
       setSaveNotice({text:closed?'本次跟进已关闭，沟通记录已保存。':recordProgress?'进度已保存，跟进安排已更新。':'跟进安排已保存。'})
     } catch {
       setSaveNotice({text:'已保存，列表暂未更新。请点击「刷新待办」。',error:true});closeEditor?.()
     }
   } catch(failure) {
     setError(failure instanceof Error?failure.message:'保存失败，请重试。')
   } finally {
     setBusy(false)
   }
 }
 const updatingProgress=edit?.action==='complete'
 const editReason=reasonOf(edit?.row.customer.followup_reason)
 const editFields=parseFollowupReason(edit?.row.customer.followup_reason).fields
 const currentNext=edit?.row.next||''
 return <><section className={editor?"followup-board my-tasks":"page followup-board my-tasks"}>
 {!editor&&<>
 <header className="mt-hero"><div><span className="mt-eyebrow">{new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',weekday:'long'}).format(new Date())} · 我的工作空间</span><h1>我的待办 {pendingCount!==undefined&&<small style={{fontSize:14}}>未完成 {pendingCount}</small>}</h1></div><div className="mt-header-controls"><div className="mt-header-actions">{createTask&&<button className="primary" onClick={()=>createTask(day)}>＋ 新建待办</button>}<button onClick={()=>setMore(true)}>更多</button><button className="mt-refresh-button" disabled={refreshing} aria-busy={refreshing} onClick={()=>void refreshList()}><RefreshCw size={16}/> {refreshing?'刷新中…':'刷新待办'}</button></div><small className="mt-refresh-feedback" role="status" data-error={!refreshing&&(saveNotice?.error??(!saveNotice&&failedSections.length>0))}>{refreshing?refreshMessage:saveNotice?.text||refreshMessage}</small></div></header>
 <div className="mt-layout"><div className="mt-main"><section className="mt-panel mt-task-paper"><div className="mt-panel-title"><h2><ClipboardList size={21}/> 客户跟进</h2><button type="button" onClick={schedule}>＋ 安排客户跟进</button><span>{shown.length} 项当前安排</span></div>
 <div className="mt-toolbar"><label><Search size={16}/><input aria-label="搜索跟进客户" placeholder="搜索客户、联系人、产品或邮箱" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="筛选跟进状态" value={filter} onChange={e=>setFilter(e.target.value)}>{['全部','跟进日期待核','今日到期','3 天内到期','7 天内到期','后续跟进','待定'].map(s=><option key={s}>{s}</option>)}</select><select aria-label="按事由筛选" value={reasonFilter} onChange={e=>setReasonFilter(e.target.value)}>{['全部事由',...reasons,'未分类'].map(v=><option key={v}>{v}</option>)}</select><select aria-label="按联系人员筛选" value={mailboxFilter} onChange={e=>setMailboxFilter(e.target.value)}><option value="all">所有联系人员</option><option value="zhiwu">Zhiwu</option><option value="peter">同事：peter</option></select>{selectedDate&&<button onClick={()=>setSelectedDate('')}>清除 {selectedDate.slice(5)}</button>}</div>
 <div className="mt-task-scroll">{groups.map(g=>{const list=shown.filter(g.match);return <details className={'mt-group '+g.tone} key={g.name} open={g.tone!=='later'||filter!=='全部'||!!query||!!selectedDate}><summary><span>{g.name}</span><small>{list.length} 项</small></summary>{list.map(r=><article className="mt-task" key={r.customer.id}><button className="mt-complete" aria-label={'完成跟进：'+r.customer.company_name} title="记录沟通结果并安排下一步" onClick={()=>start(r,'complete')}><Check size={15}/></button><div className="mt-task-body"><button className="mt-customer followup-identity" onClick={()=>openCustomer(r.customer)}>{present(r).label}<ArrowUpRight size={13}/></button><CustomerContact customer={r.customer}/><FollowupLines brief={present(r)}/>{r.emails.length>0&&<small className="followup-reason">有未回复来信 {r.emails.length} 封</small>}<details className="mt-evidence"><summary>查看沟通与来源</summary><p>{r.latest?.date||'暂无日期'} · {r.latest?.content||'暂无沟通记录'}</p><small>来源：{r.source}</small><p>{present(r).full}</p>{r.dateReview&&<p>原日期后已有 {r.reviewDate} 的人工沟通，请核对安排；原事项尚未确认完成。</p>}{r.customer.followup_date_placeholder&&<p>占位日期不参与提醒。</p>}{r.emails.map(e=><button key={e.id} onClick={()=>openEmail(e)}>邮件待核 · {e.subject}</button>)}</details></div><div className="mt-row-actions"><button className={'mt-due '+g.tone} onClick={()=>start(r,'reschedule')} title="修改或核对跟进日期">{r.date || '安排日期'}{r.dateReview?<small>日期待核</small>:(r.days===null||r.days>=0)&&<small>{r.status}</small>}<small>编辑安排</small></button>
 <button type="button" className="mt-progress-action" disabled={busy} onClick={()=>start(r,'complete')}>更新进度</button></div></article>)}{!list.length&&<p className="mt-empty">{g.tone==='urgent'?'当前没有到期待处理的跟进。':'暂无符合条件的安排。'}</p>}</details>})}
 </div></section></div><aside className="mt-side"><section className="mt-panel mt-projects"><div className="mt-panel-title"><h2><BriefcaseBusiness size={20}/> 客户项目</h2><span>进行中</span></div><div>{projects.filter(p=>!['Won','Lost','Maintain Relationship'].includes(p.stage)).slice(0,4).map((p,i)=><button key={p.id} onClick={()=>openProject?.(p)}><span className={'mt-project-icon tone-'+i}><BriefcaseBusiness size={19}/></span><span><b>{p.project_name}</b><small>{data.customers.find(c=>c.id===p.customer_id) ? customerIdentity(data.customers.find(c=>c.id===p.customer_id)!).label : '客户待关联'}</small></span><ArrowUpRight size={13}/></button>)}</div>{!projects.filter(p=>!['Won','Lost','Maintain Relationship'].includes(p.stage)).length&&<p className="mt-empty">暂无进行中的客户项目。</p>}</section><section className="mt-panel mt-calendar"><div className="mt-panel-title"><h2><CalendarDays size={20}/> 跟进日程</h2><span>{week[0].slice(0,7)}</span></div><div className="mt-week-nav"><button aria-label="上一周" onClick={()=>setWeekOffset(v=>v-1)}><ChevronLeft size={16}/></button><button onClick={()=>{setWeekOffset(0);setSelectedDate('')}}>回到今天</button><button aria-label="下一周" onClick={()=>setWeekOffset(v=>v+1)}><ChevronRight size={16}/></button></div><div className="mt-week">{week.map(d=><button key={d} aria-pressed={day===d} onClick={()=>setSelectedDate(d)}><small>{new Intl.DateTimeFormat('zh-CN',{weekday:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z')).replace('周','')}</small><b>{d.slice(8)}</b><i className={rows.some(r=>r.date===d)?'has-task':''}/></button>)}</div><div className="mt-agenda"><h3>{day===today?'今天':day.slice(5)}的安排 <span>{agenda.length}</span></h3>{agenda.length?agenda.map(r=><article key={r.customer.id} className="mt-agenda-entry">
 <button type="button" className="mt-customer followup-identity" onClick={()=>openCustomer(r.customer)}>{present(r).label}<ArrowUpRight size={13}/></button>
 <CustomerContact customer={r.customer}/><FollowupLines brief={present(r)}/>
 <button type="button" className="mt-progress-action" disabled={busy} onClick={()=>start(r,'complete')}>更新进度</button>
 </article>):<p className="mt-empty">这一天尚未安排客户跟进。<br/>可点击下方按钮选择客户。</p>}<button type="button" onClick={schedule}>＋ 为当天安排客户</button></div></section>
 </aside></div></>}
 {choosing&&<div className="online-edit-backdrop"><section className="online-edit-dialog" role="dialog" aria-modal="true" aria-label="选择跟进客户"><header><h2>安排客户跟进</h2><button onClick={()=>setChoosing(false)}>取消</button></header><label>选择客户<select autoFocus defaultValue="" onChange={e=>{
   const row=reminderRows(data,today,true).find(r=>r.customer.id===e.target.value)
   if(row){setChoosing(false);start(row,'reschedule');setScheduleDate(day)}
 }}><option value="" disabled>请选择客户</option>{data.customers.filter(c=>!['Lost','Closed','已流失','已关闭'].includes(c.customer_stage)).map(c=><option key={c.id} value={c.id}>{customerIdentity(c).label}</option>)}</select></label></section></div>}
 {more&&<div className="online-edit-backdrop"><section className="online-edit-dialog mt-more" role="dialog" aria-modal="true" aria-label="历史与说明"><header><h2>历史与说明</h2><button onClick={()=>setMore(false)}>关闭</button></header>
 <details><summary>已关闭的跟进（{data.customers.filter(customerFollowupClosed).length}）</summary>{reminderRows(data,reminderToday(),true).filter(r=>customerFollowupClosed(r.customer)).map(r=><p key={r.customer.id}><button onClick={()=>openCustomer(r.customer)}>{customerIdentity(r.customer).label}</button> {!['Lost','Closed','已流失','已关闭'].includes(r.customer.customer_stage)&&<button onClick={()=>{setMore(false);start(r,'reschedule')}}>重新安排跟进</button>}</p>)}</details>
 <p className="trade-footnote">邮件新增提醒起点：{new Date(data.mail_baseline).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}（北京时间）。旧邮件保留在邮件中心，不计作新增待办。邮件已关联跟进记录或有同线程发送证据后消除标记；没有发送证据时不推断已回复。数据范围遵循当前账号邮箱权限。</p>
 </section></div>}
 {edit&&<div className="online-edit-backdrop">
  <section className="online-edit-dialog mt-followup-dialog" role="dialog" aria-modal="true" aria-labelledby="mt-followup-title"
    onKeyDown={event=>{if(event.key==='Escape'&&!busy){event.stopPropagation();dismissEditor()}}}>
   <h2 id="mt-followup-title">{updatingProgress?'更新进度':'编辑跟进安排'}</h2>
   <p className="mt-followup-subject">{customerIdentity(edit.row.customer).label}</p>
   <form onSubmit={saveFollowup}>
    {updatingProgress&&<label>本次沟通结果<textarea autoFocus name="content" required rows={3} maxLength={20000} placeholder="例如：客户确认样品已收到，预计下周给出测试反馈"/></label>}
    {updatingProgress&&<label className="mt-followup-close"><input type="checkbox" checked={closed} onChange={event=>setClosed(event.target.checked)}/>本次跟进已关闭</label>}
    <fieldset className="mt-followup-next" hidden={closed} disabled={closed}>
     {updatingProgress&&<label>下一步行动<textarea name="next" required rows={2} maxLength={10000} defaultValue={currentNext}/></label>}
     <label>下次跟进日期{updatingProgress?'':'（可清空，转为待定）'}<input name="date" type="date" required={updatingProgress} defaultValue={scheduleDate||edit.row.date||''}/></label>
    </fieldset>
    <div className="followup-fields">
     {updatingProgress&&<label>实际沟通日期<input name="communicationDate" type="date" required max={today} defaultValue={today}/></label>}
     <label>信息来源<select name="source" defaultValue={edit.row.customer.followup_source||'未注明'}>{['邮箱','微信','WhatsApp','GPT','人工确认','未注明'].map(source=><option key={source}>{source}</option>)}</select></label>
     <label>等谁处理<select name="side" defaultValue={editFields.side||''}><option value="">待核对</option><option value="us">等我方</option><option value="customer">等客户</option></select></label>
    </div>
    <details className="mt-followup-options" open={updatingProgress?undefined:true}>
     <summary>更多跟进信息</summary>
     <label>跟进事由<select name="reasonTag" defaultValue={editReason.tag==='未分类'?'':editReason.tag}><option value="">未分类</option>{reasons.map(reason=><option key={reason}>{reason}</option>)}</select></label>
     <label>跟进事项<input name="reason" placeholder="例如：核对 PI 有效期、跟进样品发货" defaultValue={editReason.text||currentNext}/></label>
     <div className="followup-fields">
      <label>状态一句话<input name="statusSummary" maxLength={160} defaultValue={updatingProgress?'':editFields.status||''}/></label>
      <label>等待起始日期<input type="date" name="waitingSince" max={today} defaultValue={editFields.waitingSince||''}/></label>
      <label>最近来信日期（补录）<input type="date" name="incomingDate" max={today} defaultValue={editFields.incomingDate||''}/></label>
     </div>
    </details>
    {error&&<p role="alert">{error}</p>}
    <footer><button type="button" disabled={busy} onClick={dismissEditor}>取消</button><button type="submit" className="primary" disabled={busy}>{busy?'正在保存…':closed?'保存并关闭跟进':updatingProgress?'保存进度':'保存安排'}</button></footer>
   </form>
  </section>
 </div>}
 </section>{history}</>
}

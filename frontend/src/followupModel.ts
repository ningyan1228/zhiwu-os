import type { Customer, Followup, MailActivityItem, MailEmail } from './types'
export type ReminderCustomer=Customer & {followup_revision?:number;followup_closed?:boolean;followup_reason?:string|null;followup_source?:string|null;followup_date_placeholder?:boolean}
export type ReminderFollowup=Followup & {created_at?:string;channel?:string;email_id?:string}
export type ReminderSnapshot={latest_incoming?:Record<string,string>;customers:ReminderCustomer[];followups:ReminderFollowup[];emails:MailEmail[];mail_baseline:string;mailboxes:{id:string;email:string;key:string}[];mail_sync:{status:string;last_sync_time?:string}[]}
const dayFormat = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
export const reminderToday=()=>dayFormat.format(new Date())
export function validDay(value?:string|null){return !!value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value}
const isManualFollowup=(f:ReminderFollowup)=>!f.content.startsWith('邮件自动归档：')&&!f.content.startsWith('资料补充：')&&f.channel!=='archive_evidence'&&f.channel!=='archive_snapshot'
const recentFollowupFirst=(a:ReminderFollowup,b:ReminderFollowup)=>b.date.localeCompare(a.date)||(b.created_at||'').localeCompare(a.created_at||'')||(b.id||'').localeCompare(a.id||'')
export function latestManualFollowup(customerId:string, followups:ReminderFollowup[]){
 return followups.filter(f=>f.customer_id===customerId&&validDay(f.date)&&isManualFollowup(f)).sort(recentFollowupFirst)[0]
}

export type CustomerDayFilter = 'all' | 'contacted' | 'progress'
export type CustomerDayActivity = { contacted: boolean; progress: ReminderFollowup[]; received: number; sent: number }
export function customerActivityForDay(data: ReminderSnapshot, day: string, emails: MailActivityItem[]) {
  const activity = new Map<string,CustomerDayActivity>()
  if (!validDay(day)) return activity
  for (const customer of data.customers) {
    activity.set(customer.id, { contacted: customer.last_contact_date===day, progress: [], received:0, sent:0 })
  }
  for (const record of data.followups) {
    const item = activity.get(record.customer_id)
    if (!item || record.date!==day) continue
    if (isManualFollowup(record) && record.content.trim()) {
      item.progress.push(record)
      item.contacted = true
    } else if (record.email_id && record.content.startsWith('邮件自动归档：')) {
      item.contacted = true
    }
  }
  for (const email of emails) {
    const item = email.customer_id && activity.get(email.customer_id)
    const time = Date.parse(email.received_at)
    if (!item || email.direction==='unverified' || !Number.isFinite(time) || dayFormat.format(time)!==day) continue
    item.contacted = true
    item[email.direction] += 1
  }
  for (const item of activity.values()) item.progress.sort(recentFollowupFirst)
  return activity
}
export function customerPlan(customer:Customer,followups:ReminderFollowup[]){
 const latest=latestManualFollowup(customer.id,followups)
 return {latest,text:customerFollowupClosed(customer)?'':latest?.next_action?.trim()||'',source:latest?'最近沟通约定':'尚无实际跟进记录'}
}
export const customerFollowupClosed=(customer:ReminderCustomer)=>!!customer.followup_closed||['Lost','Closed','已流失','已关闭'].includes(customer.customer_stage)
export const effectiveFollowupDate=(customer:ReminderCustomer)=>customerFollowupClosed(customer)||customer.followup_date_placeholder?null:validDay(customer.next_followup_date)?customer.next_followup_date:null
export function reminderTiming(value?:string|null,today=reminderToday()){
 const days=validDay(value)?Math.round((Date.parse(value!+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000):null
 return {days,status:days===null?'待定':days<0?'已逾期':days===0?'今日到期':days<=3?'3 天内到期':days<=7?'7 天内到期':'后续跟进'}
}
export function followupAssessment(customer:ReminderCustomer,followups:ReminderFollowup[],today=reminderToday()){
 const date=effectiveFollowupDate(customer),timing=reminderTiming(date,today),manual=latestManualFollowup(customer.id,followups)
 // Explicitly scheduled dates remain authoritative, including overdue dates.
 // Legacy dates can carry a review hint without masking the actual saved date.
 const dateReview=!!(!customer.followup_revision&&date&&timing.days!==null&&timing.days<0&&manual&&manual.date>=date&&manual.date<=today)
 return {...timing,dateReview,status:timing.status,reviewDate:dateReview?manual!.date:null}
}
export function reminderRows(data:ReminderSnapshot,today=reminderToday(),includeClosed=false){
 return data.customers.filter(c=>includeClosed||!customerFollowupClosed(c)).map(c=>{
  const latest=latestManualFollowup(c.id,data.followups)
  const date=c.followup_date_placeholder?null:validDay(c.next_followup_date)?c.next_followup_date:null
  const emails=data.emails.filter(e=>e.customer_id===c.id&&!e.is_internal_sender).sort((a,b)=>b.received_at.localeCompare(a.received_at))
  return {customer:c,latest,date,...followupAssessment(c,data.followups,today),latestIncoming:data.latest_incoming?.[c.id],next:customerPlan(c,data.followups).text,source:latest?.channel||(latest?.email_id?'邮箱':c.followup_source||'未注明'),emails}
 }).sort((a,b)=>(a.dateReview?1e8:a.days??Infinity)-(b.dateReview?1e8:b.days??Infinity)||a.customer.company_name.localeCompare(b.customer.company_name))
}
export type ReminderRow=ReturnType<typeof reminderRows>[number]

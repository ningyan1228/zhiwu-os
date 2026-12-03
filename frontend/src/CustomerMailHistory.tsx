import { useEffect, useState } from 'react'
import { api } from './api'
import type { MailActivityItem } from './types'

const mailDate = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
const directionLabels = { received:'客户来信', sent:'我方发出', unverified:'方向待核' }

export function CustomerMailHistory({customerId,openEmail}: {customerId:string;openEmail:(id:string)=>Promise<void>}) {
  const [emails,setEmails] = useState<MailActivityItem[]>([])
  const [offset,setOffset] = useState(0)
  const [attempt,setAttempt] = useState(0)
  const [loading,setLoading] = useState(true)
  const [hasMore,setHasMore] = useState(false)
  const [error,setError] = useState('')

  useEffect(()=>{
    let current = true
    setLoading(true)
    setError('')
    api.customerEmailActivity(customerId,offset).then(rows=>{
      if(!current)return
      setEmails(previous=>offset===0?rows:[...new Map([...previous,...rows].map(row=>[row.id,row])).values()])
      setHasMore(rows.length===100)
    }).catch(reason=>{
      if(current)setError(reason instanceof Error?reason.message:'邮件历史暂时无法读取。')
    }).finally(()=>{if(current)setLoading(false)})
    return ()=>{current=false}
  },[customerId,offset,attempt])

  return <div className="communication-timeline">
    {error&&<p role="alert">{error} <button onClick={()=>setAttempt(n=>n+1)}>重试读取</button></p>}
    {!error&&!loading&&emails.length===0&&<p className="detail-empty">当前账号暂无该客户的已同步邮件。</p>}
    {emails.map(email=><button className="communication-item email-timeline-item" key={email.id} onClick={()=>{
      void openEmail(email.id).catch(reason=>setError(reason instanceof Error?reason.message:'无法打开原邮件。'))
    }}>
      <time>{mailDate.format(new Date(email.received_at))}</time>
      <div><b>{directionLabels[email.direction]} · {email.subject}</b><span>{email.sender}</span></div>
    </button>)}
    {loading&&<p role="status">正在读取往来邮件…</p>}
    {hasMore&&!loading&&!error&&<button onClick={()=>setOffset(value=>value+100)}>查看更早邮件</button>}
  </div>
}

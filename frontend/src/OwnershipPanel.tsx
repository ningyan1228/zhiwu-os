import {attribution, ownershipSummary} from './customerOwnership'
import {staffLabel} from './mailIdentity'
import type {Customer} from './types'
export function CustomerOwnership({customer}:{customer:Customer}) {
 const a=attribution(customer)
 return <section aria-label="客户业务归属"><p>{ownershipSummary(customer)}</p><p>当前负责人：{staffLabel(a.current_owner)} · 实际跟进人员：{staffLabel(a.followup_person || customer.latest_contact_person)}</p><small>核实状态：{a.verification==='email-verified'?'邮件已核实':a.verification==='user-confirmed'?'用户确认；原邮件待独立核实':'待核实'}。共享账号和后续回复不改变开发归属。</small>{a.evidence_note&&<p>{a.evidence_note}</p>}</section>
}

import type { ReminderRow } from './followupModel'
import { customerIdentity } from './customerIdentity'

export type FollowupFields = { side?: 'us' | 'customer'; status?: string; action?: string; waitingSince?: string; incomingDate?: string }
const marker = '\n【待办摘要】'

export function parseFollowupReason(raw?: string | null): { reason: string; fields: FollowupFields } {
  const text = raw || ''
  const at = text.lastIndexOf(marker)
  if (at < 0) return { reason: text, fields: {} }
  try {
    const fields = JSON.parse(text.slice(at + marker.length))
    return { reason: text.slice(0, at), fields: fields && typeof fields === 'object' ? fields : {} }
  } catch { return { reason: text, fields: {} } }
}

export function encodeFollowupReason(reason: string, fields: FollowupFields) {
  const entries = Object.entries(fields).filter(([, value]) => value)
  return entries.length ? reason + marker + JSON.stringify(Object.fromEntries(entries)) : reason
}

function dateKey(raw?: string | null) {
  if (!raw || !Number.isFinite(Date.parse(raw))) return ''
  return raw.length === 10 ? raw : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(raw))
}

export function followupBrief(row: ReminderRow, incoming?: string, today?: string) {
  const { reason, fields } = parseFollowupReason(row.customer.followup_reason)
  const identity = customerIdentity(row.customer)
  const full = reason.replace(/^【[^】]+】/, '').trim() || row.next
  const actionText = row.next || ''
  const customerWaiting = /^(?:等客户|等待客户|待客户)/.test(full)
  const ownerWaiting = /^(?:等我方|我方待|等确认|样品(?:仍)?未寄|尚未寄样)/.test(full)
  const actionClause = full.match(/下一步[：:]\s*([^；;。\n｜]+)/)?.[1] || actionText.match(/下一步[：:]\s*([^；;。\n｜]+)/)?.[1] || actionText.split(/[；;。\n｜]/)[0]
  const action = fields.action || (/样品(?:仍)?未寄.*(?:运单|单号)/.test(full + actionText) ? '寄样并告知运单号' : actionClause && actionClause.length <= 76 && actionClause !== '尚未记录下一步' ? actionClause : '查看沟通记录，确认下一步')
  const side = fields.side || (customerWaiting ? 'customer' : ownerWaiting ? 'us' : undefined)
  const summary = fields.status || (customerWaiting || ownerWaiting ? full.split(/[；;。\n｜]/)[0].replace(/^(?:等待?客户|待客户|等我方|我方待|等确认)[：:]?/, '') : '')
  const since = dateKey(fields.waitingSince)
  const age = today && since ? Math.floor((Date.parse(today) - Date.parse(since)) / 86400000) : -1
  const status = side === 'customer' ? `等客户：${summary || '等待客户反馈'}` : side === 'us' ? `等我方：${summary || '处理下一步'}` : summary || '待核对当前进展和责任方'
  const incomingDate = [dateKey(incoming || row.latestIncoming), dateKey(fields.incomingDate)].sort().at(-1) || ''
  return { ...identity, status: status + (age >= 0 ? ` · 已等 ${age} 天` : ''), action, incomingDate, source: row.source, full }
}

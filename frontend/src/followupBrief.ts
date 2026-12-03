import type { ReminderRow } from './followupModel'
import { customerIdentity } from './customerIdentity'

export type FollowupFields = { side?: 'us' | 'customer'; status?: string; action?: string; waitingSince?: string; incomingDate?: string; recordDate?: string }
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
  const action = actionText || '尚未记录下一步'
  const summary = row.latest?.content?.trim().split(/[\n]/)[0] || ''
  const applies = row.latest && (fields.recordDate
    ? fields.recordDate === row.latest.date
    : row.customer.next_action?.join('；').trim() === actionText)
  const waitingText = summary || (applies ? full : '')
  const customerWaiting = /^(?:等客户|等待客户|待客户)/.test(waitingText)
  const ownerWaiting = /^(?:等我方|我方待|样品(?:仍)?未寄|尚未寄样)/.test(waitingText)
  const side = (applies ? fields.side : undefined) || (customerWaiting ? 'customer' : ownerWaiting ? 'us' : undefined)
  const since = dateKey((applies && fields.waitingSince) || (side && row.latest?.date) || '')
  const age = today && since ? Math.floor((Date.parse(today) - Date.parse(since)) / 86400000) : -1
  const status = side === 'customer' ? `等客户：${summary || '等待客户反馈'}` : side === 'us' ? `等我方：${summary || '处理下一步'}` : summary || '待核对当前进展和责任方'
  const incomingDate = [dateKey(incoming || row.latestIncoming), dateKey(fields.incomingDate)].sort().at(-1) || ''
  return { ...identity, status: status + (age >= 0 ? ` · 已等 ${age} 天` : ''), action, incomingDate, source: row.source, full }
}

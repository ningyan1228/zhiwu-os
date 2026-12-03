import {staffIdentity,staffLabel} from './mailIdentity'
import type { Customer } from './types'

export const ownershipPrefix = 'business-attribution:v1:'
export const primaryMailboxPrefix = 'contact-mailbox:'
export const workMailboxes = ['zhiwu@neonliontech.com','zhiwu@neonlion.cn','peter@neonliontech.com','info@neonlion.cn'] as const
export function primaryContactMailbox(customer: Pick<Customer,'customer_tags'>) {
  return workMailboxes.find(email=>customer.customer_tags?.includes(primaryMailboxPrefix+email))
}
export function contactMailboxes(customer: Pick<Customer,'customer_tags'|'contact_mailboxes'>) {
  const primary = primaryContactMailbox(customer)
  const addresses = [primary, ...attribution(customer).source_emails || [], ...customer.contact_mailboxes || []]
  return [...new Set(addresses.filter((email): email is string => !!email && !!staffIdentity(email)))]
}
export type Attribution = {
  business_owner?: 'peter' | 'zhiwu'; development_owner?: 'peter' | 'zhiwu'
  current_owner?: 'peter' | 'zhiwu' | null; followup_person?: 'peter' | 'zhiwu' | null
  source_emails?: string[]; verification?: 'user-confirmed' | 'email-verified' | 'pending'
  evidence_note?: string; first_contact_verified?: boolean
}
export function attribution(customer?: {customer_tags?: string[]; contact_mailboxes?: string[]; latest_contact_person?: string | null}) : Attribution {
  const rows=customer?.customer_tags?.filter(t=>t.startsWith(ownershipPrefix)) || []
  if(rows.length!==1)return {}
  try {
    const value=JSON.parse(rows[0].slice(ownershipPrefix.length))
    if(!value || typeof value!=='object' || Array.isArray(value))return {}
    if(value.business_owner && !['peter','zhiwu'].includes(value.business_owner))return {}
    if(value.source_emails && (!Array.isArray(value.source_emails) || !value.source_emails.every((e:unknown)=>typeof e==='string')))return {}
    return value
  } catch {return {}}
}
export function businessPerson(customer?: {customer_tags?: string[]; contact_mailboxes?: string[]; latest_contact_person?: string | null}) {
  const a=attribution(customer)
  return ['user-confirmed','email-verified'].includes(a.verification || '') ? a.business_owner || 'pending' : 'pending'
}
export function ownershipSummary(customer?: {customer_tags?: string[]; contact_mailboxes?: string[]; latest_contact_person?: string | null}) {
  const a=attribution(customer)
  return `业务归属：${staffLabel(businessPerson(customer))} · 联系邮箱：${[...new Set([...(a.source_emails || []),...(customer?.contact_mailboxes || [])])].join(' / ') || '待核实'}`
}

import assert from 'node:assert/strict'
import { customerActivityForDay } from '../src/followupModel.ts'

const date = '2026-12-02'
const customers = [
  { id: 'historical', last_contact_date: '2026-12-03' },
  { id: 'contact', last_contact_date: date },
  { id: 'mail' },
  { id: 'scheduled', next_followup_date: date },
  { id: 'automatic' },
]
const progress = [
  { id: 'new', customer_id: 'historical', date: '2026-12-03', content: '新的沟通结果' },
  { id: 'backfill', customer_id: 'historical', date, created_at: '2026-12-03T02:30:00Z', content: '当天的沟通结果' },
  { id: 'auto', customer_id: 'automatic', date, content: '邮件自动归档：客户来信', email_id: 'mail-auto' },
  { id: 'evidence', customer_id: 'contact', date, content: '待核的档案证据', channel: 'archive_evidence' },
]
const emails = [
  { id: '1', customer_id: 'mail', received_at: '2026-12-01T16:01:00Z', direction: 'sent' },
  { id: '2', customer_id: 'mail', received_at: '2026-12-02T15:59:00Z', direction: 'received' },
  { id: '3', customer_id: 'scheduled', received_at: '2026-12-02T16:01:00Z', direction: 'received' },
  { id: '4', customer_id: 'scheduled', received_at: '2026-12-02T12:00:00Z', direction: 'unverified' },
]
const result = customerActivityForDay({customers,followups:progress},date,emails)
assert.deepEqual(result.get('historical').progress.map(row=>row.id),['backfill'])
assert.equal(result.get('contact').contacted,true)
assert.equal(result.get('contact').progress.length,0)
assert.equal(result.get('mail').sent,1)
assert.equal(result.get('mail').received,1)
assert.equal(result.get('scheduled').contacted,false)
assert.equal(result.get('automatic').contacted,true)
assert.equal(result.get('automatic').progress.length,0)
assert.equal(customerActivityForDay({customers,followups:progress},'',emails).size,0)
console.log('Customer activity uses the recorded day, verified mail and distinct progress records')

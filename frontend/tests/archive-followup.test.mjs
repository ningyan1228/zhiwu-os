import assert from 'node:assert/strict'
import { customerPlan, latestManualFollowup, reminderRows } from '../src/followupModel.ts'
const customer={id:'customer',company_name:'Example',customer_tags:['archive-key:NL:C01','archive-sync:2026-11-24T10:00:00Z'],next_action:['核对实际结果'],next_followup_date:null}
const old={id:'old',customer_id:'customer',date:'2026-11-20',created_at:'2026-11-20T09:00:00Z',content:'旧沟通',next_action:'旧计划'}
const imported={...old,id:'evidence',date:'2026-11-24',created_at:'2026-11-24T10:00:00Z',content:'档案证据：日期已过，实际结果未知',channel:'archive_evidence'}
const snapshot={...imported,id:'snapshot',channel:'archive_snapshot',content:'资料补充：旧字段'}
assert.equal(latestManualFollowup('customer',[old,imported,snapshot]).id,'old')
assert.equal(customerPlan(customer,[old,imported]).text,'旧计划')
const newer={...old,id:'new',date:'2026-11-24',created_at:'2026-11-24T11:00:00Z',next_action:'新人工约定'}
assert.equal(customerPlan(customer,[newer,imported]).text,'新人工约定')
const row=reminderRows({customers:[customer],followups:[old,imported],emails:[]},'2026-11-24')[0]
assert.equal(row.date,null)
assert.equal(row.next,'旧计划')
assert.equal(row.status,'待定')
assert.equal(customerPlan({...customer,customer_tags:[]},[old]).text,'旧计划')
console.log('Archive provenance, manual update precedence, undated task and historical compatibility passed')

const backfill={...old,id:'backfill',date:'2026-11-21',created_at:'2026-11-30T13:00:00Z',next_action:'不得覆盖新进展'}
const scheduled={...customer,next_followup_date:'2026-11-24',followup_revision:1}
const input={customers:[scheduled],followups:[newer,backfill,imported],emails:[]}
const due=reminderRows(input,'2026-11-25')[0]
assert.equal(due.date,'2026-11-24')
assert.equal(due.status,'已逾期')
assert.equal(due.next,'新人工约定')
assert.equal(due.latest.id,'new')
assert.equal(reminderRows({...input,customers:[{...scheduled,customer_stage:'Lost'}]}).length,0)
assert.equal(customerPlan(customer,[imported]).text,'')

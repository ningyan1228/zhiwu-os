import assert from 'node:assert/strict'
import {staffIdentity,colleagueLabel} from '../src/mailIdentity.ts'
assert.equal(staffIdentity('Zhiwu <ZHIWU@NEONLION.CN>'),'zhiwu')
assert.equal(staffIdentity('zhiwu@neonliontech.com'),'zhiwu')
assert.equal(staffIdentity('info@neonlion.cn'),'peter')
assert.equal(staffIdentity('peter@neonliontech.com'),'peter')
assert.equal(colleagueLabel('Peter <info@neonlion.cn>'),'同事：peter')
assert.equal(staffIdentity('info@neonlion.cn.fake.example'),null)
assert.equal(staffIdentity('Ataur <ataur.rahman@scclbd.com>'),null)
console.log('Four mailbox identity tests passed')

import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import ts from 'typescript'
const dir=mkdtempSync(join(tmpdir(),'ownership-test-'))
try {
 for(const name of ['mailIdentity','customerOwnership']){
  const source=readFileSync(new URL(`../src/${name}.ts`,import.meta.url),'utf8').replace("'./mailIdentity'","'./mailIdentity.mjs'")
  writeFileSync(join(dir,name+'.mjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText)
 }
 const {attribution,businessPerson,ownershipSummary,ownershipPrefix}=await import(pathToFileURL(join(dir,'customerOwnership.mjs')))
 assert.equal(businessPerson({user_id:'zhiwu'}),'pending')
 const c={customer_tags:[ownershipPrefix+JSON.stringify({business_owner:'peter',verification:'user-confirmed',source_emails:['info@neonlion.cn']})],latest_contact_person:'zhiwu'}
 assert.equal(businessPerson(c),'peter')
 assert.match(ownershipSummary(c),/同事：peter/)
 assert.equal(businessPerson({...c,customer_tags:[...c.customer_tags,...c.customer_tags]}),'pending')
 assert.deepEqual(attribution({customer_tags:[ownershipPrefix+'null']}),{})
 assert.deepEqual(attribution({customer_tags:[ownershipPrefix+'{"source_emails":"broken"}']}),{})
 console.log('Ownership persistence and uncertainty tests passed')
}finally{rmSync(dir,{recursive:true,force:true})}

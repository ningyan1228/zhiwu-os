import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import ts from 'typescript'
import {archiveObject,archivePackage} from '../src/archiveResponse.ts'
for(const value of [null,undefined,[],false])assert.throws(()=>archiveObject(value,'档案'),/未完整返回/)
assert.throws(()=>archivePackage({package:null}),/未完整返回/)
assert.throws(()=>archivePackage({package:{source_base64:'',content_hash:'bad'}}),/不完整/)
assert.equal(archivePackage({package:{source_base64:'e30=',content_hash:'a'.repeat(64)}}).source_base64,'e30=')

const source=readFileSync(new URL('../src/knowledge-overrides/followupApi.ts',import.meta.url),'utf8')
const mock=source.replace(/^import .*supabase.*$/m,`const apiBaseUrl=()=> 'https://example.invalid'; const supabase={auth:{getSession:async()=>({data:{session:{user:{id:'test'},access_token:'not-a-real-token'}},error:null})}}`)
const file=new URL('../src/.followup-api-test.mjs',import.meta.url)
const originalFetch=globalThis.fetch
try {
  writeFileSync(file,ts.transpileModule(mock,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText)
  const {followupRequest}=await import(file.href)
  for(const body of ['null','{"package":']){
    globalThis.fetch=async()=>new Response(body,{status:200})
    await assert.rejects(()=>followupRequest('test','/versions'),/响应不完整/)
  }
  globalThis.fetch=async()=>new Response('{"detail":"无权访问"}',{status:403})
  await assert.rejects(()=>followupRequest('test','/versions'),/无权访问/)
  globalThis.fetch=async()=>Response.json({current_id:'version',versions:[]})
  assert.equal((await followupRequest('test','/versions')).current_id,'version')
}finally{globalThis.fetch=originalFetch;unlinkSync(file)}
console.log('Archive null/truncated responses rejected; authorization and valid responses preserved')

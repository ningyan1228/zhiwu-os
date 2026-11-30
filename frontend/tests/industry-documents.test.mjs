import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DOCUMENT_KIND, MAX_DOCUMENT_BYTES, decodeBundle, documentRoute, emptyBundle, encodeBundle } from '../src/industryDocumentModel.ts'

const document={id:'cbcfba2f-0a01-410f-b694-a571d976f761',title:'展会参考',markdown:'# 标题\n\n| 公司 | 备注 |\n|---|---|\n| Muse 样本 | 未核验 |\n\n3. 第三项\n4. 第四项\n\n[来源](https://example.com)\n\n<script>alert(1)</script>\n\n[恶意链接](javascript:alert(1))\n\n![远程图](https://example.com/tracking.png)',createdAt:'2026-11-30T00:00:00Z',updatedAt:'2026-11-30T00:00:00Z'}
assert.deepEqual(decodeBundle(encodeBundle({...emptyBundle(),documents:[document]})).documents,[document])
assert.throws(()=>encodeBundle({...emptyBundle(),documents:[{...document,markdown:'a'.repeat(MAX_DOCUMENT_BYTES+1)}]}),/256 KB/)
assert.throws(()=>encodeBundle({...emptyBundle(),documents:[{...document,title:' '}]}),/标题/)
assert.throws(()=>decodeBundle('{"schema":"unknown","documents":[]}'))
assert.equal(documentRoute('#market-intelligence'),null)
assert.equal(documentRoute(`#intelligence/documents/${document.id}/${document.id}`).documentId,document.id)
assert.equal(documentRoute('#intelligence/documents/invalid'),null)
const file=new URL('../src/.industry-markdown-test.mjs',import.meta.url)
try {
  writeFileSync(file,ts.transpileModule(readFileSync(new URL('../src/IndustryMarkdown.tsx',import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText)
  const {IndustryMarkdown}=await import(file.href)
  const html=renderToStaticMarkup(React.createElement(IndustryMarkdown,{markdown:document.markdown}))
  assert.match(html,/<h1>标题<\/h1>/)
  assert.match(html,/<table>/)
  assert.match(html,/<ol start="3">/)
  assert.match(html,/href="https:\/\/example.com"/)
  assert.doesNotMatch(html,/<script|javascript:|<img|tracking\.png/)
} finally {unlinkSync(file)}
console.log('Markdown rendering, safe links, private route parsing, size limits and round-trip preservation passed')

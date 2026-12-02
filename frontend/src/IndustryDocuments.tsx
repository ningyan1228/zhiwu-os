import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from './knowledge-generated/lib/supabase'
import { IndustryMarkdown } from './IndustryMarkdown'
import { DOCUMENT_KIND, MAX_DOCUMENT_BYTES, decodeBundle, documentRoute, emptyBundle, encodeBundle, type DocumentBundle, type IndustryDocument } from './industryDocumentModel'

const Context = createContext<{owner:string; ids:Set<string>; ready:boolean; changed:(id:string,has:boolean)=>void}>({owner:'',ids:new Set(),ready:false,changed:()=>{}})
export function IndustryDocumentsProvider({owner,children}:{owner:string;children:ReactNode}) {
  const [ids,setIds]=useState(new Set<string>()),[ready,setReady]=useState(false),[error,setError]=useState(''),[attempt,retry]=useState(0)
  const [hash,setHash]=useState(location.hash)
  useEffect(()=>{const update=()=>setHash(location.hash);window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update)},[])
  useEffect(()=>{
    let active=true;setIds(new Set());setReady(false);setError('')
    if(owner&&supabase)void (async()=>{
      const next=new Set<string>()
      for(let start=0;;start+=500){
        const {data,error}=await supabase!.from('bookmarks_notes').select('object_id').eq('owner_id',owner).eq('object_type',DOCUMENT_KIND).order('object_id').range(start,start+499)
        if(error)throw error
        data?.forEach(row=>next.add(row.object_id));if(!data||data.length<500)break
      }
      if(active){setIds(next);setReady(true)}
    })().catch(()=>{if(active)setError('文档标记读取失败，请重试。')})
    return()=>{active=false}
  },[owner,attempt])
  const route=documentRoute(hash)
  return <Context.Provider value={{owner,ids,ready,changed:(id,has)=>setIds(old=>{const next=new Set(old);if(has)next.add(id);else next.delete(id);return next})}}>
    {error&&<p role="alert">{error} <button onClick={()=>retry(n=>n+1)}>重试</button></p>}
    {route ? <section className="industry-document-page"><button className="text-button" onClick={()=>{location.hash='intelligence'}}>返回行业情报</button><h1>情报文档</h1><p className="muted">情报参考文档按账号权限访问，不进入客户库或开发成果。</p>{owner?<DocumentPanel key={`${owner}:${route.articleId}`} articleId={route.articleId} selectedId={route.documentId}/>:<p role="alert">请先登录后查看文档。</p>}</section> : children}
  </Context.Provider>
}
export function ArticleDocuments({articleId}:{articleId:string}) {
  const context=useContext(Context)
  if(!context.owner||!documentRoute(`#intelligence/documents/${articleId}`))return null
  return <div className="industry-document-marker"><button type="button" onClick={()=>{location.hash=`intelligence/documents/${articleId}`}}>{context.ids.has(articleId)?'📄 有附件文档':'＋ 添加文档'}</button>{!context.ready&&<small>文档标记读取中</small>}</div>
}

function DocumentPanel({articleId,selectedId}:{articleId:string;selectedId:string}) {
  const {owner,changed}=useContext(Context)
  const [bundle,setBundle]=useState<DocumentBundle>(emptyBundle),[version,setVersion]=useState<string|null>(null),[loaded,setLoaded]=useState(false)
  const [draft,setDraft]=useState<IndustryDocument|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[attempt,retry]=useState(0),[preview,setPreview]=useState(false)
  const lock=useRef(false),mounted=useRef(true),readSequence=useRef(0)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;readSequence.current++}},[])
  useEffect(()=>{let active=true;setLoaded(false);setError('');void (async()=>{
    const {data,error}=await supabase!.from('bookmarks_notes').select('note,updated_at').eq('owner_id',owner).eq('object_type',DOCUMENT_KIND).eq('object_id',articleId).maybeSingle()
    if(error)throw error
    if(active){const next=data?decodeBundle(data.note):emptyBundle();setBundle(next);setVersion(data?.updated_at??null);setLoaded(true);changed(articleId,next.documents.length>0)}
  })().catch(()=>{if(active)setError('文档读取失败，或当前账号无权访问。请重试。')});return()=>{active=false}},[owner,articleId,attempt])
  async function save(next:DocumentBundle){
    if(lock.current)return false
    lock.current=true;setBusy(true);setError('')
    try{
      const note=encodeBundle(next)
      const base=()=>supabase!.from('bookmarks_notes')
      const filter=(query:any)=>query.eq('owner_id',owner).eq('object_type',DOCUMENT_KIND).eq('object_id',articleId).eq('updated_at',version)
      const result=version
        ? next.documents.length ? await filter(base().update({note})).select('updated_at').maybeSingle() : await filter(base().delete()).select('updated_at').maybeSingle()
        : await base().insert({owner_id:owner,object_type:DOCUMENT_KIND,object_id:articleId,note}).select('updated_at').single()
      if(result.error)throw result.error
      if(!result.data)throw Error('文档已被其他窗口或成员修改，请重新读取后再操作。')
      if(mounted.current){setBundle(next);setVersion(next.documents.length?result.data.updated_at:null);changed(articleId,next.documents.length>0)}
      return true
    }catch(reason){if(mounted.current)setError(reason instanceof Error?reason.message:'保存失败，内容已保留；如有其他成员同时修改，请重新读取。');return false}
    finally{lock.current=false;if(mounted.current)setBusy(false)}
  }
  const selected=bundle.documents.find(d=>d.id===selectedId)
  return <div className="industry-documents">
    {error&&<p role="alert">{error} <button disabled={busy} onClick={()=>retry(n=>n+1)}>重新读取</button></p>}
    {!loaded ? <p role="status">{error?'暂未读取文档。':'正在读取文档…'}</p> : <>
      <div className="industry-document-toolbar"><strong>{bundle.documents.length} 份文档</strong><button disabled={busy||!!draft} onClick={()=>{setDraft({id:crypto.randomUUID(),title:'',markdown:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});setPreview(false);setError('')}}>上传或粘贴文档</button></div>
      <ul className="industry-document-list">{bundle.documents.map(doc=><li key={doc.id}><a href={`#intelligence/documents/${articleId}/${doc.id}`} aria-current={selectedId===doc.id?'page':undefined}>{doc.title}</a><small>{new Date(doc.updatedAt).toLocaleDateString('zh-CN')}</small><button disabled={busy||!!draft} onClick={()=>{setDraft({...doc});setPreview(false);setError('')}}>替换 / 编辑</button><button disabled={busy||!!draft} onClick={async()=>{if(!confirm(`删除文档“${doc.title}”？此操作不会删除情报正文。`))return;if(await save({...bundle,documents:bundle.documents.filter(d=>d.id!==doc.id)})&&selectedId===doc.id)location.hash=`intelligence/documents/${articleId}`}}>删除</button></li>)}</ul>
      {!bundle.documents.length&&!draft&&<p>暂无附件。上传 .md 文件或粘贴 Markdown，即可在站内阅读。</p>}
      {selectedId&&!selected&&!draft&&<p role="alert">文档不存在、已删除或当前账号无权访问。</p>}
      {draft?<form className="industry-document-form" onSubmit={async e=>{e.preventDefault();readSequence.current++;const next={...draft,title:draft.title.trim(),updatedAt:new Date().toISOString()};const documents=bundle.documents.some(d=>d.id===next.id)?bundle.documents.map(d=>d.id===next.id?next:d):[...bundle.documents,next];if(await save({...bundle,documents})){setDraft(null);location.hash=`intelligence/documents/${articleId}/${next.id}`}}}>
        <label>文档标题<input required maxLength={200} disabled={busy} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
        <label>上传 Markdown 文件<input type="file" accept=".md,text/markdown" disabled={busy} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;const sequence=++readSequence.current;setError('');try{if(!/\.md$/i.test(file.name))throw Error('请选择 .md 文件。');if(file.size>MAX_DOCUMENT_BYTES)throw Error('单份文档不能超过 256 KB。');const markdown=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).replace(/^\uFEFF/,'');if(mounted.current&&sequence===readSequence.current)setDraft(current=>current?{...current,title:current.title||file.name.replace(/\.md$/i,''),markdown}:null)}catch(reason){setError(reason instanceof Error?reason.message:'文件读取失败，请使用 UTF-8 编码。')}}}/></label>
        <label>Markdown 内容<textarea required rows={18} disabled={busy} value={draft.markdown} onChange={e=>{readSequence.current++;setDraft({...draft,markdown:e.target.value})}}/></label>
        <p className="muted">单份 256 KB，每条情报最多 20 份、合计 1 MB。仅对现有情报授权账号可见。</p>
        <div className="industry-document-toolbar"><button type="submit" disabled={busy}>{busy?'保存中…':'保存文档'}</button><button type="button" disabled={busy} onClick={()=>setPreview(v=>!v)}>{preview?'收起预览':'预览排版'}</button><button type="button" disabled={busy} onClick={()=>{readSequence.current++;setDraft(null);setError('')}}>取消</button></div>
        {preview&&<IndustryMarkdown markdown={draft.markdown}/>}
      </form>:selected&&<article className="industry-document-reading"><h2>{selected.title}</h2><IndustryMarkdown markdown={selected.markdown}/></article>}
    </>}
  </div>
}

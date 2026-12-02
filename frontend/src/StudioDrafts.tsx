import { useEffect, useState, type FormEvent } from 'react'
import { Pencil } from 'lucide-react'
import { useAccountSession } from './knowledge-generated/lib/accountSession'
import { supabase } from './knowledge-generated/lib/supabase'
import { listProducts } from './knowledge-generated/lib/workspace'

type Draft = {
  id: string
  title: string | null
  body: string
  translation_zh: string | null
  status: 'draft' | 'needs_review'
  updated_at: string
}

const editableStatuses = ['draft', 'needs_review']
const fields = 'id,title,body,translation_zh,status,updated_at'
const pageSize = 12

export function StudioDrafts({ productKey, refreshKey }: { productKey: string; refreshKey: number }) {
  const owner = useAccountSession().user?.id
  if (!owner || !supabase) return null
  return <SavedDrafts key={`${owner}:${productKey}`} owner={owner} db={supabase} productKey={productKey} refreshKey={refreshKey}/>
}

function SavedDrafts({ owner, db, productKey, refreshKey }: { owner: string; db: NonNullable<typeof supabase>; productKey: string; refreshKey: number }) {
  const [rows, setRows] = useState<Draft[]>([])
  const [editing, setEditing] = useState<Draft | null>(null)
  const [page, setPage] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [request, setRequest] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const product = (await listProducts()).find(row => row.import_key === productKey)
        if (!active) return
        if (!product) { setRows([]); setHasNext(false); return }
        const offset = page * pageSize
        const { data, error: failure } = await db.from('drafts').select(fields)
          .eq('owner_id', owner).eq('product_id', product.id).in('status', editableStatuses)
          .order('updated_at', { ascending: false }).order('id').range(offset, offset + pageSize)
        if (failure) throw failure
        if (active) { setRows(data.slice(0, pageSize) as Draft[]); setHasNext(data.length > pageSize) }
      } catch (failure) {
        if (active) setError(`草稿读取失败。${describe(failure)}`)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [db, owner, page, productKey, refreshKey, request])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || saving) return
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '').trim()
    const body = String(data.get('body') ?? '').trim()
    const translation = String(data.get('translation_zh') ?? '').trim()
    if (!title || !body) { setError('请填写标题和正文。'); return }
    setError('')
    setSaving(true)
    try {
      const { data: saved, error: failure } = await db.from('drafts').update({
        title, body, translation_zh: translation || null,
      }).eq('id', editing.id).eq('owner_id', owner).eq('updated_at', editing.updated_at)
        .in('status', editableStatuses).select('id').maybeSingle()
      if (failure) throw failure
      if (!saved) throw new Error('这份草稿已更新或状态已变化。请先复制当前修改，再取消并重新读取草稿。')
      setEditing(null)
      setNotice('草稿已保存。')
      setPage(0)
      setRequest(value => value + 1)
    } catch (failure) {
      setError(describe(failure))
    } finally {
      setSaving(false)
    }
  }

  return <section className="card studio-saved-drafts" aria-label="已保存草稿">
    <div className="card-heading"><h2>已保存草稿</h2><button type="button" className="secondary-button" disabled={loading || !!editing} onClick={() => setRequest(value => value + 1)}>刷新</button></div>
    {error && <p className="form-message" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {editing ? <form className="ask-card studio-draft-form" key={editing.id} onSubmit={save}>
      <label>标题<input autoFocus name="title" required maxLength={300} defaultValue={editing.title ?? ''}/></label>
      <label>正文<textarea name="body" required rows={8} defaultValue={editing.body}/></label>
      <label>中文对照<textarea name="translation_zh" rows={5} defaultValue={editing.translation_zh ?? ''}/></label>
      <div className="draft-actions"><button type="button" className="secondary-button" disabled={saving} onClick={() => { setEditing(null); setError('') }}>取消</button><button type="submit" className="primary-button" disabled={saving}>{saving ? '正在保存…' : '保存修改'}</button></div>
    </form> : loading ? <p role="status">正在读取草稿…</p> : <>
      {rows.map(row => <div key={row.id} className="source-row studio-draft-row"><div><strong>{row.title || '未命名草稿'}</strong><small>{row.status === 'needs_review' ? '待复核' : '草稿'} · {new Date(row.updated_at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}</small></div><button type="button" className="text-button" onClick={() => { setEditing(row); setError(''); setNotice('') }}><Pencil size={15}/>编辑</button></div>)}
      {!rows.length && !error && <p className="muted">{page ? '这一页没有草稿。' : '当前产品暂无已保存的草稿。'}</p>}
      {(page > 0 || hasNext) && <div className="draft-actions"><button type="button" className="secondary-button" disabled={!page} onClick={() => setPage(value => value - 1)}>上一页</button><button type="button" className="secondary-button" disabled={!hasNext} onClick={() => setPage(value => value + 1)}>下一页</button></div>}
    </>}
  </section>
}

function describe(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return '请稍后重试。'
}

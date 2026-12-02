import { useRef, useState, type FormEvent } from 'react'
import { Archive, X } from 'lucide-react'
import { api } from './api'
import type { ArchivedFollowup, ArchivedProduct, Product } from './types'
import './RecordArchives.css'

type ArchiveProps = {
  subject: string
  label: string
  targets?: Product[]
  save: (reason: string, primaryId?: string) => Promise<unknown>
  refresh: () => Promise<unknown>
}

export function RecordArchiveButton({ subject, label, targets, save, refresh }: ArchiveProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const reason = String(form.get('reason') || '').trim()
    const target = String(form.get('primary') || '')
    if (!reason) { setError('请填写原因。'); return }
    setBusy(true)
    setError('')
    try {
      await save(reason, target || undefined)
      dialog.current?.close()
      setNotice('已保存。')
      try { await refresh() }
      catch { setNotice('已保存，请刷新页面查看最新列表。') }
    } catch (failure) {
      setError(message(failure))
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button type="button" className="secondary record-archive-entry" onClick={() => {
      setError(''); setNotice(''); dialog.current?.querySelector('form')?.reset(); dialog.current?.showModal()
    }}><Archive size={15} aria-hidden="true"/>{label}</button>
    {notice && <small role="status">{notice}</small>}
    <dialog ref={dialog} className="online-edit-dialog operational-edit-dialog record-archive-dialog" aria-label={label} onCancel={event => { if (busy) event.preventDefault() }}>
      <form onSubmit={submit}>
        <header><div><h2>{label}</h2><p>{subject}</p></div><button type="button" className="secondary" aria-label="关闭" onClick={() => dialog.current?.close()} disabled={busy}><X size={18}/></button></header>
        {targets && <label>处理方式<select name="primary"><option value="">单独归档</option>{targets.map(item => <option key={item.id} value={item.id}>并入 {item.product_code} · {item.product_name}</option>)}</select></label>}
        <label>原因<textarea name="reason" required maxLength={1000} rows={3} placeholder={targets ? '例如：旧草稿，已由主画像覆盖' : '例如：同一次沟通重复录入'}/></label>
        <p>{targets ? '并入后可在主画像查看相关客户和历史；原画像可从归档列表恢复。' : '这条记录将移出当前沟通列表。归档记录保留原内容、操作时间和原因。'}</p>
        {error && <p className="login-error" role="alert">{error}</p>}
        <footer><button type="button" disabled={busy} className="secondary" onClick={() => dialog.current?.close()}>取消</button><button type="submit" className="primary" disabled={busy}>{busy ? '正在保存…' : '确认保存'}</button></footer>
      </form>
    </dialog>
  </>
}

export function ProductArchiveButton({ product, products, refresh }: { product: Product; products: Product[]; refresh: () => Promise<unknown> }) {
  return <RecordArchiveButton label="归档 / 并入" subject={`${product.product_code} · ${product.product_name}`}
    targets={products.filter(item => item.id !== product.id)}
    save={(reason, primary_id) => api.archiveProduct(product.id, { archived: true, reason, primary_id })} refresh={refresh}/>
}

function RestoreButton({ run }: { run: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <><button type="button" className="secondary" disabled={busy} onClick={async () => {
    setBusy(true); setError('')
    try { await run() }
    catch (failure) { setError(message(failure)) }
    finally { setBusy(false) }
  }}>{busy ? '正在恢复…' : '恢复'}</button>{error && <p role="alert">{error}</p>}</>
}

export function ArchivedProducts({ rows, products, refresh }: { rows: ArchivedProduct[]; products: Product[]; refresh: () => Promise<unknown> }) {
  return <details className="record-archive-list"><summary>已归档画像（{rows.length}）</summary>
    {!rows.length && <p>暂无已归档画像。</p>}
    {rows.map(row => {
      const primary = products.find(item => item.id === resolveProductId(row.id, rows))
      return <article key={row.id}><b>{row.product_code} · {row.product_name}</b>{primary && <p>主画像 {primary.product_code} · {primary.product_name}</p>}
        <AuditTrail trail={row.archive_reason} date={row.archived_at}/><RestoreButton run={async () => {
          await api.archiveProduct(row.id, { archived: false, expected_archived_at: row.archived_at }); await refresh()
        }}/></article>
    })}
  </details>
}

export function ArchivedFollowups({ customerId, refresh }: { customerId: string; refresh: () => Promise<unknown> }) {
  const [rows, setRows] = useState<ArchivedFollowup[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setBusy(true); setError('')
    try { setRows(await api.archivedFollowups(customerId)) }
    catch (failure) { setError(message(failure)) }
    finally { setBusy(false) }
  }

  return <details className="record-archive-list" onToggle={event => { if (event.currentTarget.open) void load() }}>
    <summary>已归档跟进</summary><button type="button" className="secondary" disabled={busy} onClick={() => void load()}>刷新归档</button>
    {error && <p role="alert">{error}</p>}{busy && <p role="status">正在查询归档…</p>}
    {!busy && !error && !rows.length && <p>暂无归档记录。</p>}
    {rows.map(row => <article key={row.id}><b>{row.date}</b><p>{row.content}</p>{row.next_action && <small>下一步 {row.next_action}</small>}
      <AuditTrail trail={row.archive_reason} date={row.archived_at}/><RestoreButton run={async () => {
        await api.archiveFollowup(row.id, { archived: false, expected_archived_at: row.archived_at })
        setRows(items => items.filter(item => item.id !== row.id)); await refresh()
      }}/></article>)}
  </details>
}

function AuditTrail({ trail, date }: { trail?: string | null; date: string }) {
  return <details><summary>归档说明 · {date.slice(0, 10)}</summary><p className="record-archive-trail">{trail || '归档原因未记录'}</p></details>
}

export function resolveProductId(id: string, archived: ArchivedProduct[]) {
  const visited = new Set<string>()
  let current = id
  while (!visited.has(current)) {
    visited.add(current)
    const next = archived.find(row => row.id === current)?.merged_into_product_id
    if (!next) return current
    current = next
  }
  return id
}

function message(error: unknown) {
  return error instanceof Error ? error.message : '操作未完成，请刷新后重试。'
}

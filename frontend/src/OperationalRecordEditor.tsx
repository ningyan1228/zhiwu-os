import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Pencil, X } from 'lucide-react'
import { api } from './api'
import './OnlineEditing.css'

type Option = { value: string; label: string }
export type RecordField = {
  key: string
  label: string
  required?: boolean
  multiline?: boolean
  step?: string
  options?: Option[]
  maxLength?: number
  pattern?: string
}

const documentTypes = ['TDS', 'SDS', 'COA', '报价单', '产品图片', '认证文件', '邮件附件', '其他资料']
const orderStatuses = ['待PI/合同确认', '待付款', '生产中', '待出运', '已出运', '已完成', '已取消']
const options = (values: string[]) => values.map(value => ({ value, label: value }))

export const supplierDocumentFields: RecordField[] = [
  { key: 'file_name', label: '显示名称', required: true, maxLength: 255 },
  { key: 'document_type', label: '资料类型', required: true, options: options(documentTypes) },
  { key: 'source', label: '来源', required: true, maxLength: 255 },
  { key: 'internal_notes', label: '内部备注', multiline: true, maxLength: 10000 },
]

export function salesOrderFields(status: string): RecordField[] {
  return [
    { key: 'status', label: '订单进度', required: true, options: options([...new Set([...orderStatuses, status])]) },
    { key: 'lead_time', label: '交期', maxLength: 500 },
    { key: 'specification', label: '规格', maxLength: 500 },
    { key: 'packaging', label: '包装', maxLength: 500 },
    { key: 'quantity', label: '数量', maxLength: 500 },
    { key: 'quantity_unit', label: '数量单位', maxLength: 500 },
    { key: 'unit_price', label: '单价', step: '0.0001' },
    { key: 'amount', label: '订单金额', step: '0.01' },
    { key: 'currency', label: '币种（如 USD）', required: true, maxLength: 3, pattern: '[A-Za-z]{3}' },
    { key: 'incoterm', label: '贸易条款', maxLength: 500 },
    { key: 'loading_port', label: '起运港', maxLength: 500 },
    { key: 'destination_port', label: '目的港', maxLength: 500 },
    { key: 'payment_terms', label: '付款条款', multiline: true, maxLength: 10000 },
    { key: 'execution_notes', label: '执行备注', multiline: true, maxLength: 10000 },
  ]
}

type EditableRecord = { id: string } & Record<string, unknown>
type Props<Row extends EditableRecord> = {
  resource: 'sales_orders' | 'supplier_documents' | 'product_customer_relations'
  record: Row
  title: string
  subject: string
  fields: RecordField[]
  saved: (row: Row) => void | Promise<void>
  disabled?: boolean
}

export function OperationalRecordEditor<Row extends EditableRecord>({ resource, record, title, subject, fields, saved, disabled }: Props<Row>) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [snapshot, setSnapshot] = useState<EditableRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (snapshot && !dialog.current?.open) dialog.current?.showModal()
  }, [snapshot])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!snapshot || busy) return
    const data = new FormData(event.currentTarget)
    const changes: Record<string, unknown> = {}
    const expected: Record<string, unknown> = {}
    for (const field of fields) {
      const old = snapshot[field.key] ?? null
      const input = String(data.get(field.key) ?? '').trim()
      if (field.required && !input) {
        setFeedback(`请填写${field.label}。`)
        return
      }
      if (input !== String(old ?? '').trim()) {
        changes[field.key] = input || null
        expected[field.key] = old
      }
    }
    if (!Object.keys(changes).length) {
      setFeedback('内容没有变化。')
      return
    }
    setBusy(true)
    setFeedback('')
    try {
      const row = await api.editOnlineRecord<Row>(resource, snapshot.id, changes, expected)
      dialog.current?.close()
      setNotice('已保存')
      try { await saved(row) }
      catch { setNotice('已保存，刷新页面可查看最新汇总。') }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : '保存失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button className="secondary operational-edit-trigger" type="button" disabled={disabled} aria-label={`${title}：${subject}`} onClick={() => {
      setSnapshot(record)
      setNotice('')
      setFeedback('')
    }}><Pencil size={14} aria-hidden="true"/>{title}</button>
    {notice && <small className="operational-saved" role="status">{notice}</small>}
    <dialog ref={dialog} className="online-edit-dialog operational-edit-dialog" aria-label={title} onClose={() => setSnapshot(null)} onCancel={event => {
      if (busy) event.preventDefault()
    }}>
      {snapshot && <form onSubmit={save}>
        <header><div><h2>{title}</h2><p>{subject}</p></div><button type="button" className="secondary" aria-label="关闭" disabled={busy} onClick={() => dialog.current?.close()}><X size={18}/></button></header>
        <div className="form-grid">
          {fields.map(field => {
            const value = String(snapshot[field.key] ?? '')
            return <label key={field.key} className={field.multiline ? 'wide' : undefined}>
              {field.label}{field.required && ' *'}
              {field.options ? <select name={field.key} defaultValue={value} required={field.required}>
                {!field.options.some(option => option.value === value) && <option value={value}>{value || '请选择'}</option>}
                {field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select> : field.multiline ? <textarea name={field.key} defaultValue={value} required={field.required} maxLength={field.maxLength}/> :
                <input name={field.key} defaultValue={value} required={field.required} maxLength={field.maxLength} pattern={field.pattern}
                  type={field.step ? 'number' : 'text'} step={field.step} min={field.step ? 0 : undefined}/>}
            </label>
          })}
        </div>
        {feedback && <p className="login-error" role="alert">{feedback}</p>}
        <footer><button type="button" className="secondary" disabled={busy} onClick={() => dialog.current?.close()}>取消</button><button type="submit" className="primary" disabled={busy}>{busy ? '正在保存…' : '保存修改'}</button></footer>
      </form>}
    </dialog>
  </>
}

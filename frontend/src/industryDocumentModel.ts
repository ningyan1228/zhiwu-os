export const DOCUMENT_KIND = 'industry-documents/v1'
export const MAX_DOCUMENT_BYTES = 256 * 1024
export const MAX_BUNDLE_BYTES = 1024 * 1024
export type IndustryDocument = { id: string; title: string; markdown: string; createdAt: string; updatedAt: string }
export type DocumentBundle = { schema: typeof DOCUMENT_KIND; documents: IndustryDocument[] }
export const emptyBundle = (): DocumentBundle => ({ schema: DOCUMENT_KIND, documents: [] })
export function encodeBundle(bundle: DocumentBundle) {
  if (bundle.documents.length > 20) throw Error('每条情报最多保存 20 份文档。')
  for (const doc of bundle.documents) {
    if (!doc.title.trim() || doc.title.length > 200) throw Error('请填写 1–200 字的文档标题。')
    if (!doc.markdown.trim()) throw Error('请上传或粘贴文档内容。')
    if (new TextEncoder().encode(doc.markdown).length > MAX_DOCUMENT_BYTES) throw Error('单份文档不能超过 256 KB。')
  }
  const text = JSON.stringify(bundle)
  if (new TextEncoder().encode(text).length > MAX_BUNDLE_BYTES) throw Error('该情报的文档总量不能超过 1 MB。')
  return text
}
export function decodeBundle(text: string): DocumentBundle {
  const value = JSON.parse(text)
  if (value.schema !== DOCUMENT_KIND || !Array.isArray(value.documents) || value.documents.some((d: IndustryDocument) => !d || !['id','title','markdown','createdAt','updatedAt'].every(k => typeof (d as any)[k] === 'string'))) throw Error('文档格式无法读取，请保留原记录并联系维护人员。')
  return value
}
export function documentRoute(hash: string) {
  const match = /^#intelligence\/documents\/([a-f0-9-]{36})(?:\/([a-f0-9-]{36}))?$/i.exec(hash)
  return match ? { articleId: match[1], documentId: match[2] || '' } : null
}

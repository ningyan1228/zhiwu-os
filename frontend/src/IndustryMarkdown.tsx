import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function safeDocumentUrl(url: string) {
  return /^(https?:\/\/|mailto:)/i.test(url) ? url : ''
}
export function IndustryMarkdown({ markdown }: { markdown: string }) {
  return <div className="industry-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={safeDocumentUrl} components={{
    a: ({href,children}) => href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
    img: ({alt}) => <span className="muted">[图片：{alt || '外部图片不自动加载'}]</span>,
    table: ({children}) => <div className="industry-document-table" tabIndex={0} role="region" aria-label="文档表格"><table>{children}</table></div>,
  }}>{markdown}</ReactMarkdown></div>
}

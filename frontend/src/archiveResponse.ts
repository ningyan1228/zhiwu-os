export function archiveObject(value: unknown, label: string): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw Error(`${label}未完整返回，请重新读取。此错误不表示客户记录为零或数据已删除。`)
  }
  return value as Record<string, any>
}
export function archivePackage(snapshot: unknown) {
  const value = archiveObject(snapshot, '完整档案响应')
  const pack = archiveObject(value.package, '完整档案数据包')
  if (typeof pack.source_base64 !== 'string' || !pack.source_base64 || typeof pack.content_hash !== 'string' || !/^[a-f0-9]{64}$/i.test(pack.content_hash)) {
    throw Error('完整档案数据包内容不完整，请重新读取。实时 CRM 与档案快照分别保存。')
  }
  return pack
}

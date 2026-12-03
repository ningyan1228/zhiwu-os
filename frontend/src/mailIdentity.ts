// Identity is based on the actual From address, never names or quoted body text.
export function colleagueLabel(value?: string | null): string | null {
  const raw = (value || '').trim()
  const address = (raw.match(/<([^<>]+)>\s*$/)?.[1] || raw).trim().toLowerCase()
  return ['info@neonlion.cn', 'peter@neonliontech.com'].includes(address) ? '同事：peter' : null
}

export function staffIdentity(value?: string | null): 'peter' | 'zhiwu' | null {
  if (colleagueLabel(value)) return 'peter'
  const raw = (value || '').trim()
  const address = (raw.match(/<([^<>]+)>\s*$/)?.[1] || raw).trim().toLowerCase()
  return ['zhiwu@neonliontech.com', 'zhiwu@neonlion.cn'].includes(address) ? 'zhiwu' : null
}
export const staffLabel = (person?: string | null) => person === 'peter' ? '同事：peter' : person === 'zhiwu' ? 'Zhiwu' : '待核实'

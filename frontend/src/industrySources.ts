const sourcePrefix = /^\s*(?:[-*]\s+)?(?:来源|原文|出处|source)\s*[:：]\s*/i
const webAddress = /https?:\/\/[^\s<>"'，。；！？、【】《》]+/gi

function readableUrl(match: string) {
  let candidate = match.replace(/[.,;!?\]）]+$/, '')
  while (candidate.endsWith(')') && candidate.split(')').length > candidate.split('(').length) {
    candidate = candidate.slice(0, -1)
  }
  try {
    const url = new URL(candidate)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
    return url.href
  } catch {
    return null
  }
}

export function industrySources(text: string) {
  const explicit = new Set<string>()
  const all = new Set<string>()
  const body = text.split(/\r?\n/).map(line => {
    const sourceLine = sourcePrefix.test(line)
    const display = line.replace(webAddress, match => {
      const url = readableUrl(match)
      if (!url) return match
      all.add(url)
      if (!sourceLine) return match
      explicit.add(url)
      return ''
    }).trimEnd()
    return sourceLine && !display.replace(sourcePrefix, '').replace(/[\s.,;!?。；，！？、()（）\[\]]/g, '') ? null : display
  }).filter(line => line !== null).join('\n').trimEnd()
  return { body, links: [...(explicit.size ? explicit : all)] }
}

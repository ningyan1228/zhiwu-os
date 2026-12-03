type IdentityInput = {
  country?: string | null
  company_name?: string | null
  company?: string | null
  contact_person?: string | null
  customer_name?: string | null
  product_interest?: string | null
  product?: string | null
  email?: string | null
  source_metadata?: string | null
  subject?: string | null
  customer_tags?: string[]
}

const placeholders = /^(?:[-—]+|待(?:补充|确认|核(?:实|对)?)|未提供(?:客户|联系人)?(?:姓名|名称)?|未知|unknown|n\/?a|null)(?:$|[：:（(])/i
export const known = (value?: string | null) => {
  const text = value?.trim() || ''
  return placeholders.test(text) ? '' : text
}

const countryAliases: Record<string, string> = {
  'united states of america': '美国', usa: '美国', uk: '英国', 'viet nam': '越南', vietnam: '越南',
  'south korea': '韩国', 'republic of korea': '韩国', 'russian federation': '俄罗斯', turkey: '土耳其',
  turkiye: '土耳其', 'hong kong sar': '中国香港', 'czech republic': '捷克', 'uae': '阿联酋',
}
const englishRegions = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })
const chineseRegions = new Intl.DisplayNames('zh-CN', { type: 'region', fallback: 'none' })
const regions = new Map<string, string>()
for (const a of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') for (const b of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  const code = a + b
  const english = englishRegions.of(code), chinese = chineseRegions.of(code)
  if (english && chinese && code !== 'ZZ') {
    regions.set(english.toLowerCase(), chinese)
    regions.set(code.toLowerCase(), chinese)
  }
}

export function chineseCountry(value?: string | null) {
  const country = known(value)
  if (!country) return '国家待核'
  const key = country.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  return countryAliases[key] || regions.get(key) || (/\p{Script=Han}/u.test(country) ? country : '国家待核')
}

export function chineseProduct(value?: string | null) {
  const product = known(value)
  if (!product) return '产品待补充'
  const askedTyr = /明确询\s*(TYR-\d+)/i.exec(product)
  if (askedTyr && product.includes('钛白粉')) return `${askedTyr[1]} 钛白粉`
  if (/玩具.*PHA.*填充纤维/.test(product) && /型号未定|型号待核/.test(product)) return 'PHA 玩具填充纤维（型号待核）'
  if (/\p{Script=Han}/u.test(product)) return product
  return product
    .replace(/bio[ -]based PHA biodegradable fib(?:er|re)s?/gi, 'PHA 生物基可降解纤维')
    .replace(/epoxidized linseed oil/gi, '环氧化亚麻油')
    .replace(/epoxidized soybean oil/gi, '环氧大豆油')
    .replace(/\bPHA latex\b/gi, 'PHA 乳液')
    .replace(/\bPHA fib(?:er|re)s?\b/gi, 'PHA 纤维')
    .replace(/waterborne chlorinated polyolefin adhesion promoter/gi, '水性氯化聚烯烃附着力促进剂')
    .replace(/water[- ]based chlorinated polypropylene dispersion/gi, '水性氯化聚丙烯分散体')
    .replace(/titanium dioxide/gi, '钛白粉')
    .replace(/\bELO\b(?![）)])/g, 'ELO 环氧化亚麻油')
}

const primaryProductPrefix = 'primary-product:'
const accountPrefix = 'identity-account:'
export const internalCustomerTag = (tag: string) => tag.startsWith('business-attribution:v1:') || tag.startsWith('contact-mailbox:') || tag.startsWith('archive-') || tag.startsWith(primaryProductPrefix) || tag.startsWith(accountPrefix)
export const primaryProductTag = (tags: string[] | undefined, productId: string) =>
  [...(tags || []).filter(tag => !tag.startsWith(primaryProductPrefix)), primaryProductPrefix + (productId || 'none')]
export const savedPrimaryProduct = (tags?: string[]) => tags?.find(tag => tag.startsWith(primaryProductPrefix))?.slice(primaryProductPrefix.length)

export function customerIdentity(input: IdentityInput) {
  const company = known(input.company_name) || known(input.company)
  const contact = known(input.contact_person) || known(input.customer_name)
  const platformAccount = input.source_metadata?.match(/(?:账号|用户名|account)[：:\s]+([a-z0-9._+-]+)/i)?.[1]
    || input.source_metadata?.match(/(?:邮箱|e-?mail|from)[：:\s]+<?([a-z0-9._+-]+)@[a-z0-9.-]+/i)?.[1]
  const verifiedAccount = input.customer_tags?.find(tag => tag.startsWith(accountPrefix))?.slice(accountPrefix.length) || platformAccount
  const address = input.email?.trim().match(/^([^@\s]+)@[^@\s]+$/)
  const mailbox = address && !/^(info|sales|contact|admin|inquiry|office|support|service)$/i.test(address[1]) ? address[1] : ''
  const subject = known(input.subject)
  const name = company || contact || verifiedAccount || mailbox || (subject && subject !== input.product ? `询盘 · ${subject}` : '身份待核的客户记录')
  const country = chineseCountry(input.country)
  const product = chineseProduct(input.product_interest || input.product)
  return { name, country, product, contact: contact !== name ? contact : '', label: `【${country}】${name} · ${product}` }
}

export const inquiryIdFromHash = (hash: string) => hash.match(/^#inquiries\/([0-9a-f-]{36})$/i)?.[1]

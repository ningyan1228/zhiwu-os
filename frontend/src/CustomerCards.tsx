import { customerIdentity, known } from './customerIdentity'
import { contactMailboxes, primaryContactMailbox } from './customerOwnership'
import { staffIdentity, staffLabel } from './mailIdentity'
import type { Customer } from './types'
import './CustomerWorkspace.css'

export function CustomerContact({ customer, mailboxes: selectedMailboxes }: { customer: Customer; mailboxes?: string[] }) {
  const identity = customerIdentity(customer)
  const primary = primaryContactMailbox(customer)
  const mailboxes = selectedMailboxes ?? contactMailboxes(customer)
  const methods = [known(customer.email), known(customer.whatsapp) && `WhatsApp ${customer.whatsapp}`, known(customer.wechat) && `微信 ${customer.wechat}`].filter(Boolean)
  return <dl className="customer-contact">
    <div><dt>联系人</dt><dd>{identity.contact || known(customer.contact_person) || customer.email?.split('@')[0] || '待补充'}</dd></div>
    <div><dt>我方邮箱</dt><dd>{mailboxes.length ? mailboxes.map(email => <span key={email}>{email} · {staffLabel(staffIdentity(email))}{email === primary ? '（主联系）' : ''}</span>) : '待核实'}</dd></div>
    <div><dt>客户联系</dt><dd>{methods.length ? methods.map(method => <span key={method}>{method}</span>) : '待补充'}</dd></div>
  </dl>
}

export function CustomerCover({ customer }: { customer: Customer }) {
  const identity = customerIdentity(customer)
  const coverDirectory = `${import.meta.env.BASE_URL}material-covers/`
  const family = coverFamily(identity.product)
  return <div className="customer-card-cover">
    <img src={`${coverDirectory}${family}.jpg`} alt="" loading="lazy" decoding="async"
      onError={({currentTarget})=>{
        const fallback = coverDirectory + 'general.jpg'
        if (currentTarget.getAttribute('src') !== fallback) currentTarget.src = fallback
      }}/>
    <span>{identity.country}</span>
    <small>{family === 'general' ? '通用示意图' : '材料示意图'}</small>
  </div>
}

function coverFamily(product: string) {
  if (/亚麻油|linseed|\bELO\b/i.test(product)) return 'linseed'
  if (/钛白|二氧化钛|titanium dioxide|\bTYR[- ]?\d/i.test(product)) return 'pigment'
  if (/肥料|包膜肥|fertili[sz]er|coated urea/i.test(product)) return 'granules'
  if (/\b(?:PHA|PLA|P34HB|PHBV|PHB)\b|聚乳酸|聚羟基脂肪酸/i.test(product)) return 'biopolymer'
  if (/\b(?:CPP|CPO|MCPP)\b|聚烯烃|氯化聚丙烯|\bNL[- ]?(?:200[- ]?25|8260|H[- ]?860|W[- ]?1201)\b/i.test(product)) return 'polyolefin'
  if (/农药|制剂|杀菌剂|除草剂|pesticide|agrochemical|formulation/i.test(product)) return 'formulations'
  return 'general'
}

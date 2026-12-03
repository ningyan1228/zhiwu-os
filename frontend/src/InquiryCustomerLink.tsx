import { createContext, useContext } from 'react'
import { chineseCountry, known } from './customerIdentity'
import type { Customer } from './types'
import type { Inquiry } from './knowledge-generated/lib/inquiries'

export const InquiryCustomerContext = createContext<{customers: Customer[]; openCustomer: (customer: Customer)=>void} | null>(null)

export function InquiryCustomerLink({row}:{row:Inquiry}) {
  const context = useContext(InquiryCustomerContext)
  if (!context) return null
  const normalize = (value?:string|null) => known(value).toLowerCase()
  const country = chineseCountry(row.country)
  const matches = context.customers.filter(customer =>
    !!normalize(row.company) && normalize(row.company)===normalize(customer.company_name) &&
    !!normalize(row.customer_name) && normalize(row.customer_name)===normalize(customer.contact_person) &&
    country!=='国家待核' && country===chineseCountry(customer.country)
  )
  return matches.length===1 ? <button type="button" onClick={()=>context.openCustomer(matches[0])}>查看客户档案 ↗</button> : null
}

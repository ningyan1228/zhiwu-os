import { readFileSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
export function polishKnowledge(root) {
  function edit(name,fn){const p=join(root,name);writeFileSync(p,fn(readFileSync(p,'utf8')))}
  edit('App.tsx',s=>{
    s="import { ProductSpecs } from '@/ProductSpecs'\n"+s
    const specStart=s.indexOf('<div className="detail-section"><h3 id="product-parameters">')
    const specEnd=s.indexOf('<div className="detail-section two-columns">',specStart)
    if(specStart<0||specEnd<0)throw Error('Product parameter layout changed')
    s=s.slice(0,specStart)+`<ProductSpecs key={selected.id} specs={selected.specs} onSource={()=>knowledgeDocument().getElementById('product-handbook')?.scrollIntoView({behavior:'smooth'})}/>\n        `+s.slice(specEnd)
    s=s.replace('每个参数，都能回到原文。','产品技术资料').replace('这里展示四类公开核心产品；私人资料库可另有导入条目，两者分开统计。','按产品查牌号、参数和来源；四类核心产品资料集中查看。')
    s=s.replace('<div className="library-layout">','<div className="library-layout technical-library">')
    s=s.replace('<StatusPill status={product.status} />','')
    const start=s.indexOf("{account.status === 'anonymous' && <div className=\"login-form\">")
    const end=s.indexOf('</section>{user ? <DocumentImporter',start)
    if(start<0||end<start)throw Error('Knowledge account settings changed; review integration')
    s=s.slice(0,start)+'<p>资料已由工作站统一登录。退出或切换账号，请使用左下角的工作站账号菜单。</p>'+s.slice(end)
    return s.replace('先连接，再把资料放进来。','共用资料与设置').replace('已登录私人资料库','已连接共用资料').replace('私人资料按当前账号访问。','由工作站授权连接共用资料。')
  })
  edit('features/market/OutreachResults.tsx',s=>s.replace('看实际联系与后续进展，找到值得继续投入的方向。','来源：当前资料账号的客户开发记录；按公司去重及本页筛选统计，不含工作站 CRM 跟进计划。').replace('暂无到期计划','当前资料账号的客户开发记录暂无到期计划').replace('<summary>记录与查看实际结果</summary>','<summary>记录与查看实际结果</summary><p>第一步：搜索并选择公司；第二步：填写跟进计划或记录结果。</p>'))
  edit('lib/productMarketMap.ts',s=>s.replace("name: '环氧化亚麻油 ELO'","name: '环氧亚麻油 ELO（CAS 8016-11-3）'"))
  edit('lib/inquiries.ts',s=>s.replace('id: string; customer_name: string;', 'id: string; customer_name: string; country: string | null;').replace('id,customer_name,product,inquiry_time,status,version,position', 'id,customer_name,country,product,inquiry_time,status,version,position').replace("status: 'pending' | 'sent'", "status: 'pending' | 'sent' | 'replied' | 'closed'"))
  edit('lib/inquiries.ts',s=>s.replace("  const db=await client(ownerId)\n  const {data,error}=await db.rpc('set_inquiry_status',{p_id:row.id,p_status:status,p_expected_version:row.version})", "  let timer:ReturnType<typeof setTimeout>|undefined\n  const db=await Promise.race([client(ownerId),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('登录确认超时，请刷新页面后重试。')),8000)})]).finally(()=>clearTimeout(timer))\n  const {data,error}=await db.rpc('set_inquiry_status',{p_id:row.id,p_status:status,p_expected_version:row.version}).abortSignal(AbortSignal.timeout(20000))"))
  edit('features/inquiries/Inquiries.tsx',s=>{
    s="import { InquiryEditor } from '@/InquiryEditor'\nimport { NewInquiry } from '@/KnowledgeEntryForms'\n"+s
    s=s.replace('<dl className="inquiry-metadata">', '<InquiryEditor row={row} ownerId={ownerId} onSaved={next=>{setRow(next);onStatus(next)}}/><dl className="inquiry-metadata">')
    s=s.replace('{...r,status:next.status,version:next.version}', '{...r,customer_name:next.customer_name,country:next.country,product:next.product,inquiry_time:next.inquiry_time,status:next.status,version:next.version}')
    s=s.replace("const update=async()=>{", "const update=async(status:Inquiry['status'])=>{")
    s=s.replace("    const status=row.status==='pending'?'sent':'pending'", "")
    s=s.replace("status==='sent'?'确认已在原邮件线程实际发送这封回复？此操作只记录状态，不发送邮件。':'确认更正为待发送？原状态变更记录会保留。'", "'确认将回复状态改为'+({pending:'待发送回复',sent:'回复已发送',replied:'客户已回信',closed:'已关闭'}[status])+'？仅记录实际进展，不发送邮件。'")
    s=s.replaceAll("row.status==='sent'?'已发送':'待发送'", "({pending:'待发送回复',sent:'回复已发送',replied:'客户已回信',closed:'已关闭'}[row.status])")
    s=s.replaceAll("r.status==='sent'?'已发送':'待发送'", "({pending:'待发送回复',sent:'回复已发送',replied:'客户已回信',closed:'已关闭'}[r.status])")
    s=s.replace('<th>状态</th>', '<th>回复状态</th>')
    s=s.replaceAll('{row.customer_name}', "{row.customer_name?.trim() || `未提供姓名${row.country ? `（${row.country}）` : ''}`}")
    s=s.replaceAll('{r.customer_name}', "{r.customer_name?.trim() || `未提供姓名${r.country ? `（${r.country}）` : ''}`}")
    s=s.replace(`<button className="primary-button" disabled={busy} onClick={()=>void update()}>{busy?'保存中…':row.status==='sent'?'更正为待发送':'确认已实际发送'}</button>`, `<label>回复状态<select aria-label="回复状态" disabled={busy} value={row.status} onChange={e=>void update(e.target.value as Inquiry['status'])}><option value="pending">待发送回复</option><option value="sent">回复已发送</option><option value="replied">客户已回信</option><option value="closed">已关闭</option></select></label>`)
    s=s.replace('<p className="inquiries-guidance">回复在原邮件线程里发，保留原主题，抄送薛哥（Peter）。</p>', '<NewInquiry onSaved={()=>setRevision(v=>v+1)}/>')
    // Keep the chosen value separate from persisted state; saving is explicit.
    s=s.replace('  const mounted=useRef(true)', "  const [draftStatus,setDraftStatus]=useState<Inquiry['status']|null>(null)\n  useEffect(()=>{setDraftStatus(null)},[row?.id,row?.version])\n  const mounted=useRef(true)")
    s=s.replace(/    if\(!window\.confirm\([^\n]+\)\)return\n/, '')
    s=s.replace('value={row.status} onChange={e=>void update(e.target.value as Inquiry[\'status\'])}', 'value={draftStatus??row.status} onChange={e=>{setDraftStatus(e.target.value as Inquiry[\'status\']);setNotice(\'尚未保存，请点击保存状态。\')}}')
    s=s.replace('</select></label></footer>', '</select><button className="primary-button" disabled={busy||!draftStatus||draftStatus===row.status} onClick={()=>draftStatus&&void update(draftStatus)}>{busy?\'正在保存…\':\'保存状态\'}</button><small>只记录实际进展，不发送邮件。</small></label></footer>')
    return s
  })
  edit('features/market/CustomerFollowUp.tsx',s=>s.replace('<h1>客户跟进</h1>','<h1>团队台账</h1>').replace(
    "const access = await followupRequest<FollowupAccess>(userId, '/access', undefined, controller.signal)\n      const index = await followupRequest<FollowupVersions>(userId, '/versions', undefined, controller.signal)",
    "const [access,index] = await Promise.all([followupRequest<FollowupAccess>(userId, '/access', undefined, controller.signal),followupRequest<FollowupVersions>(userId, '/versions', undefined, controller.signal)])"))
  edit('features/market/MarketIntelligence.tsx',s=>{
    s="import { PaneResize } from '@/KnowledgePolish'\n"+s
    const start=s.indexOf('<nav className="market-tabs"'),end=s.indexOf('</nav>',start)+6
    if(start<0||end<6)throw Error('Market navigation changed')
    s=s.slice(0,start)+s.slice(end)
    const toolsBar = s.indexOf('<div className="market-results-bar compact-customer-results">')
    const nextPane = s.indexOf('<div ref={workspaceRef}', toolsBar)
    if (toolsBar < 0 || nextPane < 0) throw Error('Customer tools markup changed')
    const tools = s.slice(toolsBar, nextPane).trim()
    s = s.slice(0, toolsBar) + "{view === 'map' ? <details className=\"atlas-data-tools\"><summary>数据工具</summary>" + tools + "</details> : " + tools + "}\n    " + s.slice(nextPane)
    s=s.replace("'下载开发信'","'导出可开发客户'").replace('<span>{unsentEmails.length}</span>','<span>（{unsentEmails.length}）</span>')
    s=s.replace("{view === 'leads' && <CompanyDetail", "{view === 'leads' && wide && <PaneResize/>}\n      {view === 'leads' && <CompanyDetail")
    return s
  })
  edit('features/market/MarketConnectionStatus.tsx', s => s.replace('  return <div className=', '  if (ready) return null\n  return <div className='))
  edit('features/market/CustomerBrowseList.tsx',s=>s.replace('{marketProducts.find(p=>p.id===lead.productId)?.name}', '<span className="short-product-tag" title={marketProducts.find(p=>p.id===lead.productId)?.name}>{{\'cpp-cpo\':\'CPP / CPO\',\'nl-w1201\':\'NL-W1201\',\'elo\':\'ELO\',\'fertilizer-coating\':\'肥料包膜\'}[lead.productId]}</span>'))
  edit('features/market/CompanyDetail.tsx',s=>{
    s="import { CustomerProfileHeader } from '@/CustomerProfileHeader'\n"+s
    s=s.replace('<p className="eyebrow">COMPANY DETAIL · PUBLIC RESEARCH</p><h2 id="company-detail-title">{lead.company}</h2>', '<CustomerProfileHeader name={lead.company} subtitle="" source="客户档案 · 公开研究"/><span id="company-detail-title" className="sr-only">{lead.company}</span>')
    const start=s.indexOf('          <div className="company-detail-status">'),end=s.indexOf('</div>',start)+6
    if(start<0)throw Error('Company overview changed')
    const status=s.slice(start,end)
    s=s.slice(0,start)+s.slice(end)
    s=s.replace('<p className="company-lead-fact">','<h3 className="action-section-label">为什么值得联系</h3><p className="company-lead-fact">')
    s=s.replace('<ContactChannels lead={lead} /></section>','<h3 className="action-section-label">可用联系渠道</h3><ContactChannels lead={lead} /><button type="button" className="primary-button customer-primary-action" disabled={work.busy} onClick={()=>setActiveSection(\'outreach\')}>{ledger.status!==\'ready\'?\'核对记录并准备开发信\':sent?\'查看原开发信与跟进\':\'准备开发信\'} →</button></section>')
    s=s.replace('        evidence={<>','        evidence={<>\n          <details className="company-disclosure"><summary>收录与核验日期</summary>'+status+'</details>')
    return s
  })
}

// Apply presentation copy after the host has finished adapting the imported screens.
export function applyDatabaseCopy(root) {
  const copy = {
    'App.tsx': [
      ['登录私人资料库核对', '登录后查询'],
      ['这里展示六类公开核心产品；私人资料库可另有导入条目，两者分开统计。', '这里展示六类公开核心产品。已导入的资料可在账号资料中查询。'],
      ['直传到私人存储', '上传到账号文件存储'],
      ['在私人资料库核对', '在账号资料中查询'],
      ['当前仅启用私人资料检索', '当前仅查询资料数据库'],
      ['草稿已保存到你的私人资料库', '草稿已保存到当前账号'],
      ['尚未登录私人资料库', '资料数据库尚未连接'],
      ['登录后访问你的私人资料库。', '登录后可查询账号资料。'],
      ['正在加载你的私人数据', '正在查询账号资料'],
      ['你的私人来源列表', '当前账号的来源列表'],
      ['私人台账请使用客户跟进页搜索', '业务台账请在客户跟进页查询'],
      ['私有文件', '资料文件'],
      ['你的私有 Storage', '账号文件存储'],
      ['公开构建不含私有资料', '文件按账号权限访问'],
      ['原始附件走 Supabase 私有 Storage', '原始附件保存在受权限控制的文件存储中'],
    ],
    'features/account/TodayWorkspace.tsx': [
      ['正在读取私人客户记录…', '正在查询客户记录…'],
      ['私人客户记录未连接', '客户记录数据库未连接'],
      ['私人记录连接后显示。', '连接数据库后显示客户记录。'],
    ],
    'features/account/AccountStatusCard.tsx': [
      ['私人资料按当前账号访问。', '可查询当前账号有权限访问的资料。'],
      ['登录后可读取和保存你的私人资料。', '登录后可查询和保存账号资料。'],
    ],
    'features/inquiries/Inquiries.tsx': [
      ['正在读取私人询盘…', '正在查询询盘记录…'],
      ['登录私人资料库后查看询盘与回复。', '登录后可查询询盘及回复记录。'],
      ['完成私有表初始化和导入后', '完成询盘数据库初始化和导入后'],
    ],
    'features/learning/Learning.tsx': [
      ['登录后才读取私人进度', '登录后可查询学习进度'],
      ['你的私人资料库', '当前账号的学习记录'],
      ['保存私人笔记', '保存笔记'],
      ['保存到私人资料库', '保存到学习记录'],
      ['你的私人问题列表', '当前账号的问题列表'],
      ['已保存的私人练习', '已保存的练习'],
      ['虚构任何私有产品参数', '虚构已导入产品的参数'],
    ],
    'lib/learningContent.ts': [
      ['没有私有产品时', '尚未导入产品资料时'],
      ['不要复制私有原文到公开笔记', '不要将受限资料的原文复制到公开笔记'],
      ['任何私有产品数据', '任何受限的产品资料'],
    ],
    'features/market/CompanyDetail.tsx': [
      ['未保存的私人进度或备注', '未保存的开发进度或备注'],
    ],
    'features/market/ContactRoutePanel.tsx': [
      ['私人渠道记录尚未连接', '渠道联系记录尚未连接'],
      ['同事看不到这些私人记录', '这些记录仅当前账号可见'],
      ['登录并连接私人客户记录后', '登录并连接客户记录数据库后'],
    ],
    'features/market/CustomerContactStatus.tsx': [
      ['当前账号私人记录', '当前账号联系记录'],
    ],
    'features/market/CustomerDevelopmentPanel.tsx': [
      ['共享邮件台账和私人联系记录', '共享邮件台账和本账号联系记录'],
    ],
    'features/market/LeadPreparationShortcuts.tsx': [
      ['私人记录未连接，暂不能排除已有其他渠道联系。', '本账号的联系记录未连接，暂无法核对其他渠道是否已联系。'],
    ],
    'features/market/LeadWorkbench.tsx': [
      ['私人客户记录已连接', '客户记录数据库已连接'],
      ['正在读取私人客户记录…', '正在查询客户记录…'],
      ['连接 Supabase 并登录后，可使用私人客户记录。', '连接数据库并登录后，可查询和管理客户记录。'],
      ['私人客户记录读取失败', '客户记录查询失败'],
      ['登录并连接私人客户记录后可管理名单。', '登录并连接客户记录数据库后可管理名单。'],
      ['连接私人记录及共享发送记录后可用', '连接客户记录数据库和共享发送台账后可用'],
      ['需连接私人记录', '需连接客户记录数据库'],
      ['私人进度已保存', '开发进度已保存'],
      ['私人开发进度', '本账号开发进度'],
      ['私人进度仅当前账户可见', '开发进度仅当前账号可见'],
      ['加入私人名单', '加入我的名单'],
      ['保存私人进度', '保存开发进度'],
      ['共用收藏、私人进度和发送查重', '共用收藏、开发进度和发送查重'],
    ],
    'features/market/MarketConnectionStatus.tsx': [
      ['私人客户记录 ·', '客户记录数据库 ·'],
    ],
    'features/market/useLeadWork.ts': [
      ['无法保存私人客户记录', '无法保存客户记录'],
      ['请重新登录私人资料库。', '请重新登录后查询账号资料。'],
      ['请先登录并连接私人客户记录。', '请先登录并连接客户记录数据库。'],
      ['请点击私人记录的“重试”', '请点击客户记录旁的“重试”'],
      ['私人联系记录尚未连接', '联系记录数据库尚未连接'],
    ],
    'lib/contactCopyGuard.ts': [
      ['私人联系记录尚未连接', '联系记录数据库尚未连接'],
    ],
    'lib/inquiries.ts': [
      ['私人资料库尚未连接', '资料数据库尚未连接'],
      ['询盘私有表尚未初始化', '询盘数据库尚未初始化'],
    ],
    'lib/leadWorkStorage.ts': [
      ['请先连接私人资料库', '请先连接资料数据库'],
      ['私人客户记录格式异常', '客户记录格式异常'],
    ],
  }

  for (const [file, replacements] of Object.entries(copy)) {
    const path = join(root, file)
    let source = readFileSync(path, 'utf8')
    for (const [oldText, newText] of replacements) source = source.replaceAll(oldText, newText)
    writeFileSync(path, source)
  }
}

export function applyInquiryIdentity(root) {
  function edit(file, transform) {
    const path = join(root, file)
    const before = readFileSync(path, 'utf8')
    const after = transform(before)
    if (before === after) throw new Error(`Inquiry identity adapter did not match ${file}`)
    writeFileSync(path, after)
  }
  edit('App.tsx', source => "import { inquiryIdFromHash } from '@/customerIdentity'\n" + source
    .replace('const [page, setPage] = useState<Page>(getPage)', 'const [page, setPage] = useState<Page>(getPage)\n  const [inquiryId, setInquiryId] = useState(() => inquiryIdFromHash(window.location.hash))')
    .replace('setPage(getPage()); setFollowup', 'setPage(getPage()); setInquiryId(inquiryIdFromHash(window.location.hash)); setFollowup')
    .replace('<Inquiries />', '<Inquiries inquiryId={inquiryId} />'))
  edit('lib/inquiries.ts', source => source
    .replace('id: string; customer_name: string; country: string | null; product: string;', 'id: string; customer_name: string; company: string | null; country: string | null; source_metadata: string; product: string;')
    .replace("'id,customer_name,country,product,inquiry_time,status,version,position'", "'id,customer_name,company,country,source_metadata,product,inquiry_time,status,version,position'"))
  edit('features/inquiries/Inquiries.tsx', source => "import { customerIdentity } from '@/customerIdentity'\n" + source
    .replace('function InquiryWorkspace({ownerId}:{ownerId:string})', 'function InquiryWorkspace({ownerId,inquiryId}:{ownerId:string;inquiryId?:string})')
    .replace('[selected,setSelected]=useState<string|null>(null)', '[defaultSelected,setDefaultSelected]=useState<string|null>(null)\n  const selected=inquiryId ? rows.find(row=>row.id===inquiryId)?.id : defaultSelected')
    .replaceAll('setSelected(', 'setDefaultSelected(')
    .replace('onClick={()=>setDefaultSelected(r.id)}', "onClick={()=>{window.location.hash='inquiries/'+r.id}}")
    .replace("{row.customer_name?.trim() || `未提供姓名${row.country ? `（${row.country}）` : ''}`}", '{customerIdentity(row).label}')
    .replace("{r.customer_name?.trim() || `未提供姓名${r.country ? `（${r.country}）` : ''}`}", '{`【${customerIdentity(r).country}】${customerIdentity(r).name}`}')
    .replace('<td>{r.product}</td>', '<td>{customerIdentity(r).product}</td>')
    .replace('{selected&&<InquiryDetail', '{inquiryId&&!selected&&<p role="status">当前账号没有这条询盘。请选择上方的可用记录。</p>}{selected&&<InquiryDetail')
    .replace('customer_name:next.customer_name,country:next.country', 'customer_name:next.customer_name,company:next.company,source_metadata:next.source_metadata,country:next.country')
    .replace('export function Inquiries() {', 'export function Inquiries({inquiryId}:{inquiryId?:string} = {}) {')
    .replace('ownerId={account.user.id}/>', 'ownerId={account.user.id} inquiryId={inquiryId}/>'))
}




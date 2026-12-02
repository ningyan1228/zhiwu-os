import type { followupBrief } from './followupBrief'
import './CustomerIdentity.css'

export function FollowupLines({ brief }: { brief: ReturnType<typeof followupBrief> }) {
  return <div className="followup-lines">
    <p className="followup-status-line">{brief.status}</p>
    <p><strong>下一步：</strong>{brief.action}</p>
    <small>{[brief.contact && `联系人 ${brief.contact}`, brief.incomingDate && `最近来信 ${brief.incomingDate.slice(5)}`, `来源 ${brief.source}`].filter(Boolean).join(' · ')}</small>
  </div>
}

"""Reminder operations retain the requesting JWT and existing RLS."""
from datetime import date, datetime, timezone
from email.utils import parseaddr
from uuid import UUID
from typing import Literal
from fastapi import Header, HTTPException
from pydantic import BaseModel, Field
from .mail_identity import contact_evidence

class ReminderSave(BaseModel):
    p_customer: UUID
    p_expected: dict
    p_action: Literal['reschedule','complete']
    p_date: date | None = None
    p_closed: bool = False
    p_reason: str = Field(default='', max_length=1000)
    p_source: Literal['邮箱','微信','WhatsApp','GPT','人工确认','未注明'] = '未注明'
    p_content: str = Field(default='', max_length=20000)
    p_next_action: str = Field(default='', max_length=10000)
    p_communication_date: date | None = None

def install(app, supabase, bearer, is_internal):
    @app.get('/api/followup-reminders')
    async def snapshot(authorization: str | None = Header(default=None)):
        token = bearer(authorization)
        result = await supabase('rpc/followup_reminder_snapshot', token, 'POST', {})
        result['emails'] = [e for e in result.get('emails', []) if not is_internal(e.get('sender'))]
        # Reminder notifications exclude handled mail. Waiting time uses the latest
        # linked incoming mail, including mail already read or handled.
        latest = {}
        customer_by_id = {c['id']: c for c in result.get('customers', [])}
        address_owners = {}
        for customer in result.get('customers', []):
            address = parseaddr(customer.get('email') or '')[1].strip().casefold()
            if address and '@' in address:
                address_owners.setdefault(address, set()).add(customer['id'])
        offset = 0
        while True:
            page = await supabase(
                'emails?select=customer_id,sender,receiver,received_at,id'
                '&received_at=not.is.null&order=received_at.desc,id.desc'
                f'&limit=500&offset={offset}', token)
            for message in page:
                linked = customer_by_id.get(message.get('customer_id'))
                if linked is not None:
                    contact_evidence(linked, message)
                sender = message.get('sender') or ''
                if is_internal(sender):
                    continue
                customer_id = message.get('customer_id')
                if not customer_id:
                    matches = address_owners.get(parseaddr(sender)[1].strip().casefold(), set())
                    if len(matches) == 1:
                        customer_id = next(iter(matches))
                if customer_id:
                    latest.setdefault(customer_id, message['received_at'])
            if len(page) < 500:
                break
            offset += len(page)
        result['latest_incoming'] = latest
        return result

    @app.delete('/api/tasks/{task_id}')
    async def remove_task(task_id: UUID, authorization: str | None = Header(default=None)):
        rows = await supabase(f'tasks?id=eq.{task_id}&archived_at=is.null', bearer(authorization),
                              'PATCH', {'archived_at': datetime.now(timezone.utc).isoformat()})
        if not rows:
            raise HTTPException(404, '待办不存在或已经删除')
        return {'id': str(task_id)}

    @app.post('/api/followup-reminders/save')
    async def save(payload: ReminderSave, authorization: str | None = Header(default=None)):
        return await supabase('rpc/save_followup_reminder', bearer(authorization), 'POST', payload.model_dump(mode='json'))

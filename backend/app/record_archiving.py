"""Archive CRM records using the caller's row-level permissions."""
from asyncio import Lock
from datetime import datetime, timezone
from uuid import UUID

from fastapi import Header, HTTPException
from pydantic import BaseModel, Field

from .online_editing import cas_filter


class ArchiveChange(BaseModel):
    archived: bool
    expected_archived_at: str | None = None
    reason: str = Field(default='', max_length=1000)


class ProductArchiveChange(ArchiveChange):
    primary_id: UUID | None = None


def install(app, supabase, bearer):
    product_changes = Lock()

    async def read_record(resource, record_id, authorization):
        token = bearer(authorization)
        path = f'{resource}?id=eq.{record_id}&import_reverted=eq.false'
        records = await supabase(path + '&select=*', token)
        if not records:
            raise HTTPException(404, '记录不存在或当前账号无权访问。')
        return token, path, records[0]

    async def save(path, token, record, change, **extra):
        if record.get('archived_at') != change.expected_archived_at:
            raise HTTPException(409, '归档状态已有变化，请刷新列表后再操作。')
        if bool(record.get('archived_at')) == change.archived:
            return record
        reason = change.reason.strip()
        if change.archived and not reason:
            raise HTTPException(422, '请填写归档原因。')
        now = datetime.now(timezone.utc).isoformat()
        action = '归档' if change.archived else '恢复'
        audit = f'{now} | {action}' + (f' | {reason}' if reason else '')
        trail = '\n'.join(filter(None, [record.get('archive_reason'), audit]))
        match = '&'.join(cas_filter(field, record.get(field)) for field in ('archived_at', 'archive_reason'))
        rows = await supabase(path + '&' + match, token, 'PATCH', {
            'archived_at': now if change.archived else None, 'archive_reason': trail, **extra,
        })
        if not rows:
            raise HTTPException(409, '记录有其他更新或当前账号无权修改，请刷新列表。')
        return rows[0]

    @app.get('/api/followups/customers/{customer_id}/archived')
    async def archived_followups(customer_id: UUID, authorization: str | None = Header(default=None)):
        return await supabase(
            f'followups?customer_id=eq.{customer_id}&archived_at=not.is.null&import_reverted=eq.false'
            '&select=id,customer_id,date,content,next_action,archived_at,archive_reason&order=archived_at.desc,id',
            bearer(authorization),
        )

    @app.post('/api/followups/{record_id}/archive')
    async def archive_followup(record_id: UUID, change: ArchiveChange, authorization: str | None = Header(default=None)):
        token, path, record = await read_record('followups', record_id, authorization)
        return await save(path, token, record, change)

    @app.get('/api/archived-products')
    async def archived_products(authorization: str | None = Header(default=None)):
        return await supabase(
            'products?archived_at=not.is.null&import_reverted=eq.false'
            '&select=id,product_code,product_name,archived_at,archive_reason,merged_into_product_id&order=archived_at.desc,id',
            bearer(authorization),
        )

    @app.post('/api/products/{record_id}/archive')
    async def archive_product(record_id: UUID, change: ProductArchiveChange, authorization: str | None = Header(default=None)):
        # Product archive operations go through the same API worker. The target
        # and the source can therefore be checked together before a single write.
        async with product_changes:
            token, path, record = await read_record('products', record_id, authorization)
            if change.primary_id:
                if not change.archived or change.primary_id == record_id:
                    raise HTTPException(422, '请选择另一张有效的主画像。')
                primary = await supabase(
                    f'products?id=eq.{change.primary_id}&archived_at=is.null&import_reverted=eq.false&select=id', token,
                )
                if not primary:
                    raise HTTPException(409, '主画像已归档或不存在，请刷新后重新选择。')
            return await save(path, token, record, change, merged_into_product_id=str(change.primary_id) if change.primary_id else None)

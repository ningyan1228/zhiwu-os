"""Explicit, user-token/RLS protected editing of existing operational records."""
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Annotated, Literal
from urllib.parse import quote
from uuid import UUID
from fastapi import Header, HTTPException
from pydantic import BaseModel, Field, StringConstraints, ValidationError, field_validator

class EditRequest(BaseModel):
    changes: dict = Field(min_length=1, max_length=40)
    expected: dict = Field(max_length=40)

RequiredText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
OptionalText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Notes = Annotated[str, StringConstraints(max_length=10000)]

class SalesOrderEdit(BaseModel):
    status: RequiredText | None = None
    specification: OptionalText | None = None
    packaging: OptionalText | None = None
    quantity: OptionalText | None = None
    quantity_unit: OptionalText | None = None
    unit_price: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=4)
    amount: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    currency: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r'^[A-Za-z]{3}$')] | None = None
    incoterm: OptionalText | None = None
    loading_port: OptionalText | None = None
    destination_port: OptionalText | None = None
    lead_time: OptionalText | None = None
    payment_terms: Notes | None = None
    execution_notes: Notes | None = None

    @field_validator('status', 'currency')
    @classmethod
    def require_value(cls, value):
        if value is None:
            raise ValueError('不能清空此字段')
        return value

class SupplierDocumentEdit(BaseModel):
    file_name: RequiredText | None = None
    document_type: Literal['TDS', 'SDS', 'COA', '报价单', '产品图片', '认证文件', '邮件附件', '其他资料'] | None = None
    source: RequiredText | None = None
    internal_notes: Notes | None = None

    @field_validator('file_name', 'document_type', 'source')
    @classmethod
    def require_value(cls, value):
        if value is None:
            raise ValueError('不能清空此字段')
        return value

class ProductCustomerRelationEdit(BaseModel):
    product_id: UUID
    customer_id: UUID

OPERATIONAL_MODELS = {
    'sales_orders': SalesOrderEdit,
    'supplier_documents': SupplierDocumentEdit,
    'product_customer_relations': ProductCustomerRelationEdit,
}

# Record identifiers, ownership and source-mail contents cannot be rewritten here.
FIELDS = {
 'followups': {'date','content','next_action','status'},
 'projects': {'project_name','application','stage','notes','product_id'},
 'tasks': {'title','description','category','priority','task_date','start_time','end_time','estimated_minutes'},
 'supplier_contacts': {'name','title','mobile','phone','email','wechat','whatsapp','responsible_products','notes'},
 'supplier_products': {'product_name','reference_model','application','technical_summary','customizable','sample_available','capacity','moq','standard_lead_time','packaging','export_capacity','notes'},
 'supplier_followups': {'date','channel','content','conclusion','next_action','next_followup_date','owner_name','status'},
 'supplier_project_links': {'customer_need','reference_product','match_status','technical_match_notes','quote_status','sample_status','current_risk','next_action','next_followup_date'},
 'supplier_rfqs': {'demand_product','reference_product','end_application','technical_requirements','sample_quantity','expected_monthly_usage','expected_annual_usage','destination_country','status','sent_date','next_followup_date','reply_content'},
 **{resource: set(model.model_fields) for resource, model in OPERATIONAL_MODELS.items()},
}

def cas_filter(key, value):
    if value is None: return f'{key}=is.null'
    if isinstance(value, (dict, list)): raise HTTPException(422, '此字段请使用专用编辑表单')
    if isinstance(value, bool): raw = 'true' if value else 'false'
    else: raw = str(value)
    return f'{key}=eq.' + quote(raw, safe='')

def install(app, supabase, bearer, models):
    models = {**models, **OPERATIONAL_MODELS}

    def check(resource):
        if resource not in FIELDS: raise HTTPException(404, '此类资料不支持这个编辑入口')
    @app.get('/api/online-records/{resource}')
    async def read_records(resource: str, authorization: str | None = Header(default=None)):
        check(resource)
        filters = '&archived_at=is.null' if resource in ('followups','projects','tasks') else ''
        if resource in ('followups', 'projects'):
            filters += '&import_reverted=eq.false'
        if resource == 'product_customer_relations':
            filters = '&archived_at=is.null&import_reverted=eq.false'
        return await supabase(f'{resource}?select=*&limit=1000{filters}', bearer(authorization))

    @app.patch('/api/online-records/{resource}/{record_id}')
    async def edit_record(resource: str, record_id: UUID, payload: EditRequest, authorization: str | None = Header(default=None)):
        check(resource)
        if set(payload.changes) - FIELDS[resource] or set(payload.expected) != set(payload.changes):
            raise HTTPException(422, '只能修改表单列出的字段，且需要原值校验')
        token = bearer(authorization)
        path = f'{resource}?id=eq.{record_id}'
        if resource in ('followups', 'projects'):
            path += '&import_reverted=eq.false'
        if resource == 'product_customer_relations':
            path += '&archived_at=is.null&import_reverted=eq.false'
        rows = await supabase(path + '&select=*', token)
        if not rows: raise HTTPException(404, '记录不存在或当前账号无权访问')
        current = rows[0]
        if current.get('archived_at'): raise HTTPException(409, '记录已归档，请先恢复')
        reload_hint = '请刷新页面并核对最新内容。' if resource in OPERATIONAL_MODELS else '请重新打开，核对最新内容后保存。'
        if any(current.get(k) != v for k,v in payload.expected.items()):
            raise HTTPException(409, '这条记录已被其他人修改。' + reload_hint)
        changes = dict(payload.changes)
        for k,v in changes.items():
            if k.endswith('_date') or k == 'date':
                if not v: changes[k] = None
                else:
                    try: changes[k] = date.fromisoformat(v).isoformat()
                    except (ValueError, TypeError): raise HTTPException(422, '日期请填写 YYYY-MM-DD')
        try:
            if resource in ('sales_orders', 'supplier_documents'):
                validated = models[resource].model_validate(changes).model_dump(mode='json', exclude_unset=True)
            elif resource == 'product_customer_relations':
                validated = ProductCustomerRelationEdit.model_validate({**current, **changes}).model_dump(mode='json')
            else:
                validated = models[resource].model_validate({**current, **changes}).model_dump()
        except ValidationError as error:
            raise HTTPException(422, '; '.join(str(e['loc'][-1])+': '+e['msg'] for e in error.errors()))
        changes = {k: validated[k] for k in changes}
        for k in ('content','title','project_name','name','product_name','demand_product'):
            if k in changes and not str(changes[k] or '').strip(): raise HTTPException(422, '必填内容不能为空')
        # Filter on every changed field's original value: a concurrent writer wins,
        # instead of silently losing their newer changes between read and write.
        expected = dict(payload.expected)
        if resource == 'product_customer_relations':
            product_id, customer_id = validated['product_id'], validated['customer_id']
            for table, target_id in (('products', product_id), ('customers', customer_id)):
                if not await supabase(f'{table}?id=eq.{target_id}&archived_at=is.null&select=id', token):
                    raise HTTPException(404, '所选产品或客户已归档，或当前账号无权访问。')
            duplicate = await supabase(
                f'product_customer_relations?product_id=eq.{product_id}&customer_id=eq.{customer_id}'
                f'&id=neq.{record_id}&archived_at=is.null&import_reverted=eq.false&select=id&limit=1', token,
            )
            if duplicate:
                raise HTTPException(409, '这组产品与客户已有关联。')
            expected.update(product_id=current['product_id'], customer_id=current['customer_id'])
        if resource == 'sales_orders':
            changes['updated_at'] = datetime.now(timezone.utc).isoformat()
        condition = '&'.join(cas_filter(k,v) for k,v in expected.items())
        if resource in ('followups', 'projects', 'tasks'):
            path += '&archived_at=is.null'
        updated = await supabase(path + '&' + condition, token, 'PATCH', changes)
        if not updated:
            detail = '记录刚刚有更新，未覆盖。' + reload_hint if resource in OPERATIONAL_MODELS else '记录刚刚有更新，未覆盖。请重新打开后保存。'
            raise HTTPException(409, detail)
        return updated[0]

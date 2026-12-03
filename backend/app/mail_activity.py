"""Private mailbox activity, read through the existing user JWT and RLS."""
from datetime import date, datetime, time, timedelta, timezone
from email.utils import getaddresses
from urllib.parse import quote
from uuid import UUID

from fastapi import Header, HTTPException, Query

from .mail_identity import PETER_ADDRESSES, ZHIWU_ADDRESSES, canonical_address

SHANGHAI = timezone(timedelta(hours=8))
WORK_ADDRESSES = PETER_ADDRESSES | ZHIWU_ADDRESSES
BASE_FIELDS = "id,message_id,sender,receiver,sender_name,subject,received_at,customer_id,status"
VERIFIED_FIELDS = BASE_FIELDS + ",source_mailbox,sent_verified_at"


def work_addresses(*headers: str | None) -> set[str]:
    return {address.casefold() for _, address in getaddresses([value or "" for value in headers])} & WORK_ADDRESSES


def activity_row(row: dict, is_internal, primary: str | None = None) -> dict:
    sender = canonical_address(row.get("sender"))
    internal = is_internal(sender)
    if row.get("sent_verified_at") and sender in WORK_ADDRESSES:
        direction = "sent"
        addresses = [sender]
    elif not internal and sender and "@" in sender:
        direction = "received"
        addresses = sorted(work_addresses(row.get("receiver")) or work_addresses(row.get("source_mailbox") or primary))
    else:
        direction = "unverified"
        addresses = sorted(work_addresses(row.get("sender"), row.get("receiver"), row.get("source_mailbox")))
    return {**row, "direction": direction, "contact_mailboxes": addresses}


def install(app, supabase, bearer, settings, is_internal):
    async def read_rows(token, filters, limit, offset, verified=True):
        fields = VERIFIED_FIELDS if verified else BASE_FIELDS
        return await supabase(
            f"emails?select={fields}&order=received_at.desc,id.desc&limit={limit}&offset={offset}{filters}", token
        )

    async def mail_page(token, filters, limit, offset):
        try:
            return await read_rows(token, filters, limit, offset), True
        except HTTPException as error:
            if error.status_code != 400 or not any(c in str(error.detail) for c in ("sent_verified_at", "source_mailbox")):
                raise
            return await read_rows(token, filters, limit, offset, False), False

    async def primary_mailbox(token):
        accounts = await supabase("mailbox_accounts?select=mailbox_key,email_address&limit=1", token)
        if not accounts:
            return None
        from os import getenv
        account = accounts[0]
        key = account["mailbox_key"]
        username = getenv(f"MAILBOX_{key.upper()}_USERNAME")
        if not username and key == "zhiwu":
            username = settings().mail_username
        return username or account.get("email_address")

    @app.get("/api/email-activity")
    async def days(
        authorization: str | None = Header(default=None),
        before: date | None = None,
        days: int = Query(14, ge=1, le=31),
    ):
        token = bearer(authorization)
        today = datetime.now(SHANGHAI).date()
        end = before or today + timedelta(days=1)
        if not date(1992, 2, 1) <= end <= today + timedelta(days=1):
            raise HTTPException(422, "日期范围无效。")
        start = end - timedelta(days=days)
        lower, upper = [
            quote(datetime.combine(day, time.min, SHANGHAI).astimezone(timezone.utc).isoformat(), safe="")
            for day in (start, end)
        ]
        filters = f"&received_at=gte.{lower}&received_at=lt.{upper}"
        rows, verified = await mail_page(token, filters, 500, 0)
        all_rows = list(rows)
        while len(rows) == 500:
            rows = await read_rows(token, filters, 500, len(all_rows), verified=verified)
            all_rows.extend(rows)
        primary = await primary_mailbox(token)
        sync_rows = await supabase("email_sync?select=*&limit=1", token)
        sync = sync_rows[0] if sync_rows else {}
        return {
            "from_date": start, "before": end, "today": today,
            "emails": [activity_row(row, is_internal, primary) for row in all_rows],
            "sent_supported": verified,
            "sync_status": sync.get("status") or "Not configured",
            "sync_at": sync.get("last_sync_time"),
            "sources": sync.get("mail_activity", {}).get("sources", {}),
        }

    @app.get("/api/email-activity/customer/{customer_id}")
    async def history(customer_id: UUID, authorization: str | None = Header(default=None), offset: int = Query(0, ge=0)):
        token = bearer(authorization)
        rows, _ = await mail_page(token, f"&customer_id=eq.{customer_id}", 100, offset)
        primary = await primary_mailbox(token)
        return [activity_row(row, is_internal, primary) for row in rows]

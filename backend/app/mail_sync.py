"""Server-only IMAP reader for Zhiwu OS Mail Center.

Credentials stay in the Docker environment. This module never exposes IMAP
credentials or raw mailbox access through the browser API.
"""
from __future__ import annotations

import imaplib
import hashlib
import logging
import os
import re
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from email import policy
from email.parser import BytesParser
from email.utils import getaddresses, parseaddr, parsedate_to_datetime
from typing import Any

import httpx

from app.main import is_internal_mail_address, settings
from app.mail_activity import WORK_ADDRESSES
from app.mailbox_history import find_uids, folder_batch, sent_folder
from app.mail_identity import PETER_ADDRESSES, ZHIWU_ADDRESSES, canonical_address
from urllib.parse import quote

logger = logging.getLogger("zhiwu.mail_sync")
logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))


@dataclass(frozen=True)
class MailboxRuntime:
    """A mailbox identity from Supabase paired with server-only IMAP variables."""
    id: str | None
    owner_user_id: str
    key: str
    label: str
    email_address: str | None
    host: str | None
    port: int
    username: str | None
    password: str | None
    folder: str


def _text(message: Any) -> str:
    """Return the first plain-text part without changing the stored content."""
    if message.is_multipart():
        for part in message.walk():
            if part.get_content_type() == "text/plain" and part.get_content_disposition() != "attachment":
                return part.get_content() or ""
        for part in message.walk():
            if part.get_content_type() == "text/html" and part.get_content_disposition() != "attachment":
                return part.get_content() or ""
        return ""
    return message.get_content() or ""


def _category(subject: str, content: str) -> str:
    """Classify business mail with transparent keyword rules, never AI inference."""
    value = f"{subject} {content}".lower()
    if re.search(r"\b(pi|payment|remittance|invoice|bank slip)\b", value):
        return "payment"
    if re.search(r"\b(sample|specimen)\b", value):
        return "sample"
    if re.search(r"\b(quote|quotation|price|offer)\b", value):
        return "quotation"
    if re.search(r"\b(test|technical|tds|coa|performance|specification)\b", value):
        return "technical"
    return "customer_inquiry"


def _received_at(value: str | None) -> str:
    try:
        result = parsedate_to_datetime(value or "")
        if result.tzinfo is None:
            result = result.replace(tzinfo=timezone.utc)
        return result.astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError, IndexError):
        return datetime.now(timezone.utc).isoformat()


def _normalized(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]", "", (value or "").lower())


def _resolve_customer(
    sender: str, sender_name: str | None, customer_by_email: dict[str, str], customer_by_contact: dict[str, str],
) -> str | None:
    """Use a saved address first, then a conservative CRM contact-name match.

    Contact matching is only a fallback for obvious sender names such as
    "Dileep Pathak" -> CRM contact "Dileep". It intentionally leaves unknown
    aliases (for example a generic colleague name) unlinked for user review.
    """
    if sender.lower() in customer_by_email:
        return customer_by_email[sender.lower()]
    normalized_sender = _normalized(sender_name)
    if not normalized_sender:
        return None
    for alias, customer_id in customer_by_contact.items():
        if len(alias) >= 4 and alias in normalized_sender:
            return customer_id
    return None


def _resolve_internal_forward_customer(
    receiver: str | None, subject: str | None, content: str | None,
    customer_by_email: dict[str, str], customer_by_contact: dict[str, str],
) -> str | None:
    """Resolve a colleague-forwarded message from the customer evidence it carries.

    A message sent by Zhiwu to Peter must not associate the address of either
    colleague with a customer.  It can, however, safely be linked when the
    forwarded message contains exactly one known customer email, contact name,
    or full company name.  Ambiguous messages intentionally remain unlinked.
    """
    value = " ".join(part for part in (receiver, subject, content) if part)
    email_hits = {
        customer_by_email[address.lower()]
        for address in re.findall(r"[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}", value, flags=re.IGNORECASE)
        if address.lower() in customer_by_email
    }
    if len(email_hits) == 1:
        return next(iter(email_hits))
    if len(email_hits) > 1:
        return None

    normalized_value = _normalized(value)
    contact_hits = {
        customer_id
        for alias, customer_id in customer_by_contact.items()
        if len(alias) >= 4 and alias in normalized_value
    }
    return next(iter(contact_hits)) if len(contact_hits) == 1 else None


class MailStore:
    def __init__(self) -> None:
        self.cfg = settings()
        self.headers = {
            "apikey": self.cfg.supabase_service_role_key,
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    def request(self, method: str, path: str, payload: Any = None, prefer: str | None = None) -> Any:
        headers = dict(self.headers)
        if prefer:
            headers["Prefer"] = prefer
        with httpx.Client(timeout=20) as client:
            response = client.request(method, f"{self.cfg.supabase_url}/rest/v1/{path}", headers=headers, json=payload)
        response.raise_for_status()
        return response.json() if response.content else None

    def update_sync(self, mailbox: MailboxRuntime, status: str, total_synced: int = 0, error: str | None = None) -> None:
        self.request(
            "POST",
            "email_sync?on_conflict=user_id",
            {
                "user_id": mailbox.owner_user_id,
                "mailbox_id": mailbox.id,
                "last_sync_time": datetime.now(timezone.utc).isoformat(),
                "total_synced": total_synced,
                "status": status,
                "last_error": error,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            "resolution=merge-duplicates,return=minimal",
        )


def _customer_lookup(store: MailStore, owner_id: str) -> tuple[dict[str, str], dict[str, str], dict[str, dict[str, str | None]], dict[str, str], dict[str, str]]:
    # CRM is a shared workspace. Mail itself remains private because every email
    # record is stored under the mailbox owner's user_id.
    customers = store.request("GET", "customers?import_reverted=eq.false&archived_at=is.null&select=id,email,contact_person,company_name,last_contact_date") or []
    # A customer may be owned by Zhiwu while Peter receives a forwarded thread.
    # The synchroniser runs server-side, so it can safely use workspace mappings
    # to identify that shared customer; it still never exposes another mailbox.
    mappings = store.request("GET", "customer_email_mappings?select=customer_id,email_address,contact_name") or []
    projects = store.request("GET", "projects?import_reverted=eq.false&archived_at=is.null&select=id,customer_id,product_id&order=created_at.desc") or []
    active = {row["id"] for row in customers}
    candidates: dict[str, set[str]] = {}
    for row in customers:
        address = canonical_address(row.get("email"))
        if address and not is_internal_mail_address(address):
            candidates.setdefault(address, set()).add(row["id"])
    for row in mappings:
        address = canonical_address(row.get("email_address"))
        if address and row["customer_id"] in active and not is_internal_mail_address(address):
            candidates.setdefault(address, set()).add(row["customer_id"])
    customer_by_email = {address: next(iter(ids)) for address, ids in candidates.items() if len(ids) == 1}
    customer_by_contact: dict[str, str] = {}
    for row in [*customers, *mappings]:
        contact = _normalized(row.get("contact_person") or row.get("contact_name"))
        if contact:
            customer_by_contact[contact] = row["id"] if row.get("id") else row["customer_id"]
            # Matching a meaningful individual name supports names with a surname
            # in the mailbox while avoiding a one/two-letter initial match.
            for token in re.findall(r"[a-z0-9]+", str(row.get("contact_person") or row.get("contact_name") or "").lower()):
                if len(token) >= 4:
                    customer_by_contact.setdefault(token, row["id"] if row.get("id") else row["customer_id"])
    for row in customers:
        company = _normalized(row.get("company_name"))
        if company:
            customer_by_contact.setdefault(company, row["id"])
    project_by_customer: dict[str, dict[str, str | None]] = {}
    for project in projects:
        project_by_customer.setdefault(project["customer_id"], {"id": project["id"], "product_id": project.get("product_id")})
    contact_name_by_customer = {row["id"]: str(row.get("contact_person") or "") for row in customers}
    last_contact_by_customer = {row["id"]: str(row.get("last_contact_date") or "") for row in customers}
    return customer_by_email, customer_by_contact, project_by_customer, contact_name_by_customer, last_contact_by_customer


def _remember_mapping(store: MailStore, owner_id: str, sender: str, customer_id: str, contact_name: str | None) -> None:
    if not sender or "@" not in sender:
        return
    store.request("POST", "customer_email_mappings?on_conflict=user_id,email_address", {
        "user_id": owner_id, "customer_id": customer_id, "email_address": sender.lower(), "contact_name": contact_name or None,
    }, "resolution=merge-duplicates,return=minimal")


def _record_linked_email_activity(
    store: MailStore, owner_id: str, email: dict[str, Any], customer_id: str,
    last_contact_by_customer: dict[str, str],
) -> bool:
    """Safely make a linked email visible in the customer's CRM history.

    The email id is the idempotency key: an IMAP sync can run repeatedly
    without creating duplicate followups.  This deliberately does not infer
    or overwrite sales stage, product, or next action from raw email text.
    """
    email_id = str(email.get("id") or "")
    if not email_id:
        return False
    received_date = str(email.get("received_at") or "")[:10]
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", received_date):
        received_date = datetime.now(timezone.utc).date().isoformat()
    existing = store.request("GET", f"followups?email_id=eq.{email_id}&select=id&limit=1") or []
    created = False
    if not existing:
        subject = str(email.get("subject") or "(无主题)")
        preview = str(email.get("content_preview") or "").strip()
        store.request("POST", "followups", {
            "user_id": owner_id,
            "customer_id": customer_id,
            "email_id": email_id,
            "date": received_date,
            "content": f"邮件自动归档：{subject}" + (f"\n{preview}" if preview else ""),
            "next_action": "已自动归档，按需人工跟进",
            "status": "Done",
        }, "return=minimal")
        created = True
    previous_date = last_contact_by_customer.get(customer_id, "")
    if not previous_date or received_date > previous_date:
        store.request("PATCH", f"customers?id=eq.{customer_id}", {"last_contact_date": received_date}, "return=minimal")
        last_contact_by_customer[customer_id] = received_date
    return created


_SYSTEM_SENDER_NAMES = {"alimail", "mail delivery subsystem", "mailer daemon", "postmaster", "system", "notification"}
_SYSTEM_LOCAL_PARTS = ("no-reply", "noreply", "do-not-reply", "mailer-daemon", "postmaster", "notification", "notice")
_PERSONAL_OR_SYSTEM_DOMAINS = {"gmail.com", "qq.com", "163.com", "126.com", "outlook.com", "hotmail.com", "mail.aliyun.com"}


def _looks_like_customer_lead(sender: str, sender_name: str | None, subject: str | None, content: str | None) -> bool:
    """Keep only credible business senders for automatic *pending* CRM records."""
    address = sender.strip().lower()
    if "@" not in address or is_internal_mail_address(address):
        return False
    local_part, domain = address.rsplit("@", 1)
    if local_part.startswith(_SYSTEM_LOCAL_PARTS) or _normalized(sender_name) in {_normalized(name) for name in _SYSTEM_SENDER_NAMES}:
        return False
    value = f"{subject or ''} {content or ''}".lower()
    business_words = re.search(r"\b(inquiry|enquiry|quotation|quote|price|sample|tds|coa|product|order|technical|coating|material|resin|yarn|fiber|film)\b", value)
    purchase_intent = re.search(r"\b(we (?:are|would|need|look)|looking to source|interested in|request for|please (?:quote|send|provide|advise)|could you (?:please )?(?:send|provide|advise)|would like to (?:buy|import)|need (?:a |an )?(?:quote|price|sample))\b", value)
    # New customers are created only from an identifiable business inquiry.
    # A corporate-looking domain alone is not evidence of a prospective buyer.
    return bool(business_words and purchase_intent and _normalized(sender_name))


def _pending_company_name(sender: str) -> str:
    domain = sender.rsplit("@", 1)[-1].lower()
    return f"待确认 · {domain}"


def _create_pending_customer_from_email(
    store: MailStore, owner_id: str, email: dict[str, Any],
    customer_by_email: dict[str, str], customer_by_contact: dict[str, str],
) -> str | None:
    """Create a review-only customer from a credible, unmatched email sender."""
    sender = str(email.get("sender") or "").strip().lower()
    sender_name = str(email.get("sender_name") or "").strip()
    if not _looks_like_customer_lead(sender, sender_name, email.get("subject"), email.get("content_text") or email.get("content_preview")):
        return None
    if sender in customer_by_email:
        return customer_by_email[sender]
    company_name = _pending_company_name(sender)
    existing_company = customer_by_contact.get(_normalized(company_name))
    if existing_company:
        customer_by_email[sender] = existing_company
        return existing_company
    local_part = sender.split("@", 1)[0].replace(".", " ").replace("_", " ").strip()
    customer_rows = store.request("POST", "customers", {
        "user_id": owner_id,
        "company_name": company_name,
        "country": "待确认",
        "contact_person": sender_name or local_part or "待确认",
        "email": sender,
        "customer_stage": "New",
        "priority": "MEDIUM",
        "status_label": "待确认客户（邮件自动建档）",
        "status_tone": "attention",
        "customer_tags": ["待确认客户", "邮件自动建档"],
        "customer_summary": f"由邮件自动筛选，待确认公司名称与业务价值。来源：{sender}",
        "notes": f"自动建档来源邮件：{email.get('subject') or '(无主题)'}",
    }) or []
    if not customer_rows:
        return None
    customer_id = str(customer_rows[0]["id"])
    customer_by_email[sender] = customer_id
    customer_by_contact[_normalized(company_name)] = customer_id
    if sender_name:
        normalized_name = _normalized(sender_name)
        if normalized_name:
            customer_by_contact[normalized_name] = customer_id
    _remember_mapping(store, owner_id, sender, customer_id, sender_name or None)
    return customer_id


def _reconcile_linked_email_activity(
    store: MailStore, owner_id: str, last_contact_by_customer: dict[str, str],
) -> int:
    """Backfill CRM history for emails that were linked before this feature."""
    rows = store.request(
        "GET",
        f"emails?user_id=eq.{owner_id}&customer_id=not.is.null&select=id,customer_id,received_at,subject,content_preview&limit=500",
    ) or []
    return sum(
        _record_linked_email_activity(store, owner_id, row, str(row["customer_id"]), last_contact_by_customer)
        for row in rows
        if row.get("customer_id")
    )


def _match_customer(sender: str, receiver: str | None, customer_by_email: dict[str, str], sent=False) -> str | None:
    addresses = ({address.casefold() for _, address in getaddresses([receiver or ""])}
                 if sent else {canonical_address(sender)})
    matches = {customer_by_email[address] for address in addresses
               if not is_internal_mail_address(address) and address in customer_by_email}
    return next(iter(matches)) if len(matches) == 1 else None


def _reconcile_existing_links(store, config, customer_by_email, projects, activity_ready):
    """An exact, unique mailbox match can associate a row without creating a customer."""
    fields = "id,sender,receiver,status" + (",sent_verified_at" if activity_ready else "")
    rows = store.request("GET", f"emails?user_id=eq.{config.owner_user_id}&customer_id=is.null&select={fields}&order=received_at.desc&limit=500") or []
    linked = 0
    for row in rows:
        customer_id = _match_customer(row["sender"], row.get("receiver"), customer_by_email, bool(row.get("sent_verified_at")))
        if not customer_id:
            continue
        project = projects.get(customer_id, {})
        updated = store.request("PATCH", f"emails?id=eq.{row['id']}&customer_id=is.null", {
            "customer_id": customer_id, "project_id": project.get("id"), "product_id": project.get("product_id"),
            "status": "linked" if row["status"] in ("new_lead", "unread") else row["status"],
        }) or []
        linked += len(updated)
    return linked


def _mailbox_value(key: str, field: str, legacy: str | int | None = None) -> str | int | None:
    """Read dynamic per-member variables without keeping credentials in the database."""
    value = os.getenv(f"MAILBOX_{key.upper()}_{field}")
    return value if value not in (None, "") else legacy


def _configured_mailboxes(store: MailStore) -> list[MailboxRuntime]:
    cfg = settings()
    try:
        accounts = store.request("GET", "mailbox_accounts?is_active=eq.true&select=id,user_id,mailbox_key,label,email_address") or []
    except Exception:
        accounts = []
    result: list[MailboxRuntime] = []
    for account in accounts:
        key = str(account["mailbox_key"])
        host = _mailbox_value(key, "HOST", cfg.mail_host if key == "zhiwu" else None)
        port_value = _mailbox_value(key, "PORT", cfg.mail_port if key == "zhiwu" else 993)
        username = _mailbox_value(key, "USERNAME", cfg.mail_username if key == "zhiwu" else None)
        password = _mailbox_value(key, "PASSWORD", cfg.mail_password if key == "zhiwu" else None)
        folder = str(_mailbox_value(key, "FOLDER", cfg.mail_folder if key == "zhiwu" else "INBOX"))
        result.append(MailboxRuntime(
            id=account["id"], owner_user_id=account["user_id"], key=key, label=account["label"],
            email_address=account.get("email_address"), host=str(host) if host else None,
            port=int(port_value or 993), username=str(username) if username else None,
            password=str(password) if password else None, folder=folder,
        ))
        # Independent .cn mailboxes can feed the same private member account.
        # If the address is only an alias, its main mailbox already delivers it.
        aliases = {"zhiwu": "zhiwu@neonlion.cn", "peter": "info@neonlion.cn"}
        alias = aliases.get(key)
        alias_password = _mailbox_value(key + "_cn", "PASSWORD")
        alias_host = _mailbox_value(key + "_cn", "HOST", host)
        if alias and alias_password and alias_host and canonical_address(str(username or "")) != alias:
            result.append(MailboxRuntime(
                id=account["id"],owner_user_id=account["user_id"],key=key+"_cn",label=account["label"],
                email_address=alias,host=str(alias_host),port=int(_mailbox_value(key+"_cn","PORT",port_value) or 993),
                username=alias,password=str(alias_password),folder=str(_mailbox_value(key+"_cn","FOLDER","INBOX")),
            ))
    # Backward compatibility keeps Zhiwu's already deployed single-mailbox sync
    # working before the database migration creates mailbox_accounts.
    if not result and all((cfg.mail_host, cfg.mail_username, cfg.mail_password, cfg.mail_owner_user_id)):
        result.append(MailboxRuntime(
            id=None, owner_user_id=cfg.mail_owner_user_id or "", key="zhiwu", label="Zhiwu 的邮件中心",
            email_address=cfg.mail_username, host=cfg.mail_host, port=cfg.mail_port, username=cfg.mail_username,
            password=cfg.mail_password, folder=cfg.mail_folder,
        ))
    return result


def _activity_progress(store, owner_id):
    try:
        rows = store.request("GET", f"email_sync?user_id=eq.{owner_id}&select=mail_activity&limit=1") or []
        return (rows[0].get("mail_activity") or {}) if rows else {}
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 400 and "mail_activity" in exc.response.text:
            return None
        raise


def _sync_message(mailbox, uid, store, config, customer_by_email, projects, direction, activity_ready):
    status, parts = mailbox.uid("fetch", str(uid), "(INTERNALDATE BODY.PEEK[])")
    raw = next((item[1] for item in parts or [] if isinstance(item, tuple) and isinstance(item[1], bytes)), None)
    if status != "OK":
        raise RuntimeError("邮件读取不完整，下次同步会重试。")
    if raw is None:
        return None
    message = BytesParser(policy=policy.default).parsebytes(raw)
    sender_name, sender = parseaddr(message.get("From", ""))
    sender = sender.casefold()
    username = canonical_address(config.username)
    from_sent_folder = direction == "sent"
    headers = next((item[0] for item in parts if isinstance(item, tuple) and isinstance(item[0], bytes)), b"")
    internal_date = re.search(rb'INTERNALDATE "([^"]+)"', headers)
    try:
        stored_at = datetime.strptime(internal_date[1].decode("ascii").strip(), "%d-%b-%Y %H:%M:%S %z") if internal_date else None
    except (ValueError, UnicodeError):
        stored_at = None
    sent_on = None
    owned = ZHIWU_ADDRESSES if username in ZHIWU_ADDRESSES else PETER_ADDRESSES
    if from_sent_folder and username in WORK_ADDRESSES and sender in owned:
        try:
            sent_on = parsedate_to_datetime(message.get("Date", ""))
        except (TypeError, ValueError, IndexError):
            pass
    sent = sent_on is not None and sent_on.tzinfo is not None
    recorded_at = sent_on if sent else stored_at
    when = recorded_at.astimezone(timezone.utc).isoformat() if recorded_at else _received_at(message.get("Date"))
    receiver = ", ".join(str(message.get(field) or "") for field in ("To","Cc") if message.get(field))
    customer_id = _match_customer(sender, receiver, customer_by_email, sent) if sent or not from_sent_folder else None
    project = projects.get(customer_id or "", {})
    content = _text(message)
    message_id = str(message.get("Message-ID") or "").strip() or "rfc822-" + hashlib.sha256(raw).hexdigest()
    subject = str(message.get("Subject") or "(无主题)")
    new = {
        "user_id": config.owner_user_id, "mailbox_id": config.id, "message_id": message_id,
        "sender": sender or str(message.get("From") or "未知发件人"),
        "receiver": receiver, "sender_name": sender_name or None,
        "subject": subject, "content_preview": " ".join(content.split())[:280], "content_text": content,
        "received_at": when,
        "attachment_count": sum(1 for part in message.walk() if part.get_content_disposition()=="attachment"),
        "customer_id": customer_id, "project_id": project.get("id"), "product_id": project.get("product_id"),
        "category": _category(subject, content), "status": "linked" if customer_id else "new_lead",
    }
    if activity_ready:
        new["source_mailbox"] = sender if sent else (username if username in WORK_ADDRESSES and not from_sent_folder else None)
        if sent:
            new["sent_verified_at"] = when
    inserted = store.request("POST", "emails?on_conflict=user_id,message_id", new,
                             "resolution=ignore-duplicates,return=representation") or []
    if sent and not inserted:
        key = f"user_id=eq.{config.owner_user_id}&message_id=eq.{quote(message_id,safe='')}"
        store.request("PATCH", f"emails?{key}&sent_verified_at=is.null",
                      {"sent_verified_at":when,"received_at":when,"source_mailbox":sender,"receiver":receiver}, "return=minimal")
        if customer_id:
            store.request("PATCH", f"emails?{key}&customer_id=is.null", {
                "customer_id":customer_id,"project_id":project.get("id"),"product_id":project.get("product_id"),"status":"linked",
            }, "return=minimal")
    if sent and config.id:
        parent = str(message.get("In-Reply-To") or "").strip()
        if re.fullmatch(r"<[^<>\s]+>", parent) and not message_id.startswith("rfc822-"):
            store.request("POST", "mail_reply_evidence?on_conflict=user_id,sent_message_id,reply_to_message_id", {
                "user_id": config.owner_user_id, "mailbox_id": config.id, "reply_to_message_id": parent,
                "sent_message_id": message_id, "sent_at": when,
            }, "resolution=ignore-duplicates,return=minimal")
    return inserted[0] if inserted else None


def _sync_mailbox(store: MailStore, config: MailboxRuntime) -> dict[str, int]:
    totals = {"processed": 0, "saved": 0, "linked": 0}
    if not all((config.host, config.username, config.password, config.owner_user_id)):
        store.update_sync(config, "Not configured")
        logger.info("Mailbox %s is awaiting server-only IMAP credentials", config.key)
        return totals
    store.update_sync(config, "Running")
    try:
        failed = False
        progress = _activity_progress(store, config.owner_user_id)
        activity_ready = progress is not None
        customer_by_email, _, projects, _, last_contacts = _customer_lookup(store, config.owner_user_id)
        totals["linked"] = _reconcile_existing_links(store, config, customer_by_email, projects, activity_ready)
        limit = settings().mail_sync_max_messages
        username = config.username.casefold()
        with imaplib.IMAP4_SSL(config.host, config.port, timeout=20) as mailbox:
            mailbox.login(config.username, config.password)
            if not activity_ready:
                checked, _ = mailbox.select(config.folder, readonly=True)
                if checked != "OK":
                    raise RuntimeError("收件文件夹暂时无法读取。")
                uids = find_uids(mailbox)[-limit:]
                for uid in uids:
                    row = _sync_message(mailbox,uid,store,config,customer_by_email,projects,"received",False)
                    if row and row.get("customer_id"):
                        _record_linked_email_activity(store,config.owner_user_id,row,row["customer_id"],last_contacts)
                    totals["processed"] += 1
                    totals["saved"] += bool(row)
                _sync_sent_evidence(mailbox, store, config)
            else:
                sources = progress.setdefault("sources", {})
                source = sources.setdefault(username, {}) if username in WORK_ADDRESSES else sources.setdefault(config.key, {})
                for direction, folder in (("received",config.folder),("sent",sent_folder(mailbox))):
                    entry = source.setdefault(direction, {})
                    if folder is None:
                        entry["status"] = "unavailable"
                        store.request("PATCH", f"email_sync?user_id=eq.{config.owner_user_id}", {"mail_activity":progress}, "return=minimal")
                        continue
                    try:
                        inbox_is_same = direction=="sent" and folder.strip('"').casefold()==config.folder.casefold()
                        if inbox_is_same:
                            raise RuntimeError("已发送和收件文件夹不能相同。")
                        uids, checkpoint = folder_batch(mailbox,folder,entry.get("checkpoint",{}),limit)
                        for uid in uids:
                            row = _sync_message(mailbox,uid,store,config,customer_by_email,projects,direction,True)
                            previous = entry.get("checkpoint") or {}
                            if (direction == "received" and previous.get("validity") == checkpoint["validity"]
                                    and uid > previous.get("high", 0) and row and row.get("customer_id")):
                                _record_linked_email_activity(store,config.owner_user_id,row,row["customer_id"],last_contacts)
                            totals["processed"] += 1
                            totals["saved"] += bool(row)
                        entry.update(checkpoint=checkpoint,status="ready",at=datetime.now(timezone.utc).isoformat())
                    except (RuntimeError, imaplib.IMAP4.error, httpx.HTTPError):
                        failed = True
                        entry["status"] = "error"
                        logger.warning("Mailbox %s %s folder sync incomplete; checkpoint retained", config.key, direction)
                    store.request("PATCH", f"email_sync?user_id=eq.{config.owner_user_id}", {"mail_activity":progress}, "return=minimal")
        store.update_sync(config, "Error" if failed else "Success", totals["saved"],
                          "部分邮件文件夹未同步完成，服务会重试。" if failed else None)
        logger.info("Mailbox %s sync finished: %s", config.key, totals)
    except Exception as exc:
        logger.warning("Mailbox %s sync failed: %s", config.key, type(exc).__name__)
        store.update_sync(config,"Error",totals["saved"],"邮件同步暂未完成，服务会重试。")
    return totals


def _sync_sent_evidence(mailbox, store, config):
    """Read standard Sent folder headers only; exact Message-ID reply evidence."""
    import re
    from urllib.parse import quote
    result, folders = mailbox.list()
    if result != 'OK': return
    sent = next((line for line in (folders or []) if isinstance(line, bytes) and b'\\Sent' in line), None)
    if not sent: return
    match = re.match(rb'\([^)]*\)\s+(?:"[^"]*"|NIL)\s+(.+)$', sent)
    if not match: return
    folder = match.group(1).decode('ascii')
    result, _ = mailbox.select(folder, readonly=True)
    if result != 'OK': return
    result, data = mailbox.uid('search', None, 'ALL')
    if result != 'OK': return
    for uid in data[0].split()[-settings().mail_sync_max_messages:]:
        result, parts = mailbox.uid('fetch', uid, '(BODY.PEEK[HEADER.FIELDS (FROM MESSAGE-ID IN-REPLY-TO DATE)])')
        if result != 'OK': continue
        raw = next((p[1] for p in parts if isinstance(p, tuple) and isinstance(p[1], bytes)), None)
        if not raw: continue
        message = BytesParser(policy=policy.default).parsebytes(raw)
        sender = parseaddr(message.get('From',''))[1].lower()
        if sender != config.username.lower(): continue
        sent_id = str(message.get('Message-ID','')).strip()
        parent = str(message.get('In-Reply-To','')).strip()
        if not sent_id or not re.fullmatch(r'<[^<>\s]+>', parent): continue
        original = store.request('GET', 'emails?select=id&user_id=eq.'+config.owner_user_id+'&mailbox_id=eq.'+config.id+'&message_id=eq.'+quote(parent,safe='')) or []
        if not original: continue
        try:
            sent_date = parsedate_to_datetime(message.get('Date',''))
            if sent_date.tzinfo is None: continue
            sent_at = sent_date.astimezone(timezone.utc).isoformat()
        except (TypeError, ValueError, IndexError):
            continue
        store.request('POST','mail_reply_evidence?on_conflict=user_id,sent_message_id,reply_to_message_id',{'user_id':config.owner_user_id,'mailbox_id':config.id,'reply_to_message_id':parent,'sent_message_id':sent_id,'sent_at':sent_at},'resolution=ignore-duplicates,return=representation')


def sync_once() -> dict[str, int]:
    store = MailStore()
    mailboxes = _configured_mailboxes(store)
    if not mailboxes:
        logger.warning("IMAP sync is not configured; waiting for server-only MAILBOX_* variables")
        return {"processed": 0, "saved": 0, "linked": 0}
    totals = {"processed": 0, "saved": 0, "linked": 0}
    for mailbox_config in mailboxes:
        result = _sync_mailbox(store, mailbox_config)
        for key in totals:
            totals[key] += result[key]
    return totals


def main() -> None:
    interval = settings().mail_sync_interval_seconds
    while True:
        try:
            sync_once()
        except Exception:
            pass
        time.sleep(interval)


if __name__ == "__main__":
    main()

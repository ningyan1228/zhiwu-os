"""Work-email identity only; never infer customer ownership from account access."""
from email.utils import parseaddr, getaddresses

PETER_ADDRESSES = frozenset({'info@neonlion.cn', 'peter@neonliontech.com'})
ZHIWU_ADDRESSES = frozenset({'zhiwu@neonlion.cn', 'zhiwu@neonliontech.com'})

def canonical_address(value: str | None) -> str:
    return parseaddr(value or '')[1].strip().casefold()

def colleague_label(value: str | None) -> str | None:
    return '同事：peter' if canonical_address(value) in PETER_ADDRESSES else None

def staff_label(value: str | None) -> str | None:
    return colleague_label(value) or ('Zhiwu' if canonical_address(value) in ZHIWU_ADDRESSES else None)

def contact_evidence(customer: dict, message: dict) -> None:
    """Call in newest-first order. Contact activity never writes development ownership."""
    addresses = {address.casefold() for _, address in getaddresses([message.get('sender') or '', message.get('receiver') or ''])}
    own = addresses & (PETER_ADDRESSES | ZHIWU_ADDRESSES)
    customer['contact_mailboxes'] = sorted(set(customer.get('contact_mailboxes', [])) | own)
    sender = canonical_address(message.get('sender'))
    if not customer.get('latest_contact_person') and sender in PETER_ADDRESSES | ZHIWU_ADDRESSES:
        customer['latest_contact_person'] = 'peter' if sender in PETER_ADDRESSES else 'zhiwu'

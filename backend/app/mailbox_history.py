"""Bounded IMAP history sweeps. Checkpoints advance only after a batch is saved."""
import re


def sent_folder(mailbox):
    status, listing = mailbox.list()
    if status == "OK":
        for line in listing or []:
            if not isinstance(line, bytes):
                continue
            match = re.fullmatch(rb'\(([^)]*)\)\s+(?:"[^"]*"|NIL)\s+(.+)', line)
            if match and b"\\sent" in match[1].lower().split() and b"\\drafts" not in match[1].lower().split():
                return match[2].decode("ascii")
    return None


def find_uids(mailbox, scope=None):
    status, data = mailbox.uid("search", None, "ALL" if scope is None else "UID", *([scope] if scope else []))
    if status != "OK":
        raise RuntimeError("邮件服务器暂未返回邮件编号。")
    return sorted(int(value) for value in (data[0] or b"").split()) if data else []


def folder_batch(mailbox, folder, previous, limit):
    status, _ = mailbox.select(folder, readonly=True)
    if status != "OK":
        raise RuntimeError("邮件文件夹暂时无法读取。")
    _, response = mailbox.response("UIDVALIDITY")
    validity = (response[0] or b"").decode("ascii") if response else ""
    if not validity or validity != previous.get("validity"):
        all_uids = find_uids(mailbox)
        batch = all_uids[-limit:]
        return batch, {
            "validity": validity, "high": batch[-1] if batch else 0,
            "before": batch[0] if batch else 0, "history_complete": len(all_uids) <= len(batch),
        }
    high = previous.get("high", 0)
    recent = [uid for uid in find_uids(mailbox, f"{high + 1}:*") if uid > high][:limit]
    before = previous.get("before", 0)
    complete = bool(previous.get("history_complete"))
    older = []
    remaining = limit - len(recent)
    if remaining and not complete:
        available = find_uids(mailbox, f"1:{before - 1}") if before > 1 else []
        older = available[-remaining:]
        complete = len(available) <= len(older)
    return recent + older, {
        "validity": validity, "high": recent[-1] if recent else high,
        "before": older[0] if older else before, "history_complete": complete,
    }

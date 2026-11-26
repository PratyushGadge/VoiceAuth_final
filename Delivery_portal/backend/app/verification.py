import requests
from flask import current_app

ACCEPTED = {"accepted", "accept", "matched", "match", "found", "ok", "true", "yes", "approved"}
NOT_ACCEPTED = {
    "not_accepted", "notaccepted", "rejected", "reject", "denied", "not_found", "notfound",
    "no_match", "unmatched", "mismatch", "false", "no",
}

class VerificationError(RuntimeError):
    pass

def _parse_status(body: dict) -> str | None:
    raw = None
    for key in ("verified", "accepted", "status", "result"):
        if key in body:
            raw = body[key]
            break
    if isinstance(raw, bool):
        return "accepted" if raw else "not_accepted"
    if raw is None:
        return None
    word = str(raw).strip().lower().replace("-", "_").replace(" ", "_")
    if word in ACCEPTED:
        return "accepted"
    if word in NOT_ACCEPTED:
        return "not_accepted"
    return None

def verify_order(order: dict) -> dict:
    cfg = current_app.config
    url = cfg.get("ORDER_VERIFY_URL")
    if not url:
        raise VerificationError("ORDER_VERIFY_URL is not set on the server.")

    headers = {"Accept": "application/json"}
    if cfg.get("ORDER_VERIFY_TOKEN"):
        headers["Authorization"] = f"Bearer {cfg['ORDER_VERIFY_TOKEN']}"

    try:
        res = requests.post(url, json=order, headers=headers, timeout=cfg["ORDER_VERIFY_TIMEOUT"])
    except requests.Timeout as exc:
        raise VerificationError("The order verification server did not respond in time.") from exc
    except requests.RequestException as exc:
        current_app.logger.warning("Order verification request failed: %s", exc)
        raise VerificationError("Could not reach the order verification server.") from exc

    try:
        body = res.json()
    except ValueError:
        body = {}
    if not isinstance(body, dict):
        body = {}

    status = _parse_status(body)
    if status is None or res.status_code >= 500:
        raise VerificationError(
            f"The order verification server gave an unexpected reply (HTTP {res.status_code})."
        )

    message = body.get("message") or body.get("reason") or body.get("detail") or ""
    return {"status": status, "message": str(message)}

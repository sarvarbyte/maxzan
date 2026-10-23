"""AI provayderlariga ulanish: navbat bilan zaxira, vaqt chegarasi va "band" provayderni chetlab o'tish.

Hamma provayderlar OpenAI'ga mos /chat/completions interfeysiga ega (Groq, Gemini, OpenRouter),
shuning uchun bitta HTTP mijoz yetarli. Qo'shimcha kutubxona kerak emas.
"""

import json
import logging
import time
import urllib.error
import urllib.request
from dataclasses import dataclass

from django.conf import settings

log = logging.getLogger(__name__)

# provayder nomi -> qaysi vaqtgacha chetlab o'tiladi (time.monotonic)
_cooldown: dict[str, float] = {}
# Sozlamalar oynasida ko'rsatish uchun oxirgi holat
_status: dict[str, dict] = {}


class AIUnavailable(Exception):
    """Hech bir provayder javob bermadi (yoki kalit berilmagan)."""


@dataclass
class AIResult:
    text: str
    provider: str
    model: str
    ms: int


def configured_providers() -> list[dict]:
    return [p for p in settings.AI_PROVIDERS if p.get("key")]


def provider_status() -> list[dict]:
    now = time.monotonic()
    out = []
    for p in settings.AI_PROVIDERS:
        st = _status.get(p["name"], {})
        out.append(
            {
                "name": p["name"],
                "model": p["model"],
                "configured": bool(p.get("key")),
                "cooling_down": _cooldown.get(p["name"], 0) > now,
                "last_ok": st.get("ok"),
                "last_error": st.get("error"),
                "last_ms": st.get("ms"),
            }
        )
    return out


def _post(provider: dict, messages: list[dict], max_tokens: int, json_mode: bool) -> str:
    body = {
        "model": provider["model"],
        "messages": messages,
        "temperature": 0.3,
        "max_tokens": max_tokens,
    }
    # OpenRouter'ning tekin modellari response_format'ni har doim ham qo'llamaydi; u yerda prompt yetarli.
    if json_mode and provider["name"] in ("groq", "gemini"):
        body["response_format"] = {"type": "json_object"}
    req = urllib.request.Request(
        provider["url"],
        data=json.dumps(body).encode(),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {provider['key']}",
            # OpenRouter ilovani tanishi uchun (ixtiyoriy sarlavhalar)
            "HTTP-Referer": "https://github.com/sarvarbyte/maxzan",
            "X-Title": "Maxzan",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=settings.AI_TIMEOUT_SECONDS) as resp:
        data = json.loads(resp.read().decode())
    text = (data.get("choices") or [{}])[0].get("message", {}).get("content") or ""
    if not text.strip():
        raise ValueError("bo'sh javob")
    return text


def complete(messages: list[dict], *, max_tokens: int = 700, json_mode: bool = False) -> AIResult:
    """Provayderlarni navbat bilan sinaydi. Birinchi muvaffaqiyatli javobni qaytaradi."""
    providers = configured_providers()
    if not providers:
        raise AIUnavailable("AI kaliti sozlanmagan")

    errors = []
    now = time.monotonic()
    for provider in providers:
        name = provider["name"]
        if _cooldown.get(name, 0) > now:
            errors.append(f"{name}: dam olmoqda")
            continue
        started = time.monotonic()
        try:
            text = _post(provider, messages, max_tokens, json_mode)
        except urllib.error.HTTPError as exc:
            # 429 (band/limit) va 5xx: vaqtincha chetlab o'tamiz; 4xx (kalit/model xato) ham.
            reason = f"HTTP {exc.code}"
        except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError, json.JSONDecodeError) as exc:
            reason = type(exc).__name__
        else:
            ms = int((time.monotonic() - started) * 1000)
            _status[name] = {"ok": True, "error": None, "ms": ms}
            return AIResult(text=text, provider=name, model=provider["model"], ms=ms)

        _cooldown[name] = time.monotonic() + settings.AI_COOLDOWN_SECONDS
        _status[name] = {"ok": False, "error": reason, "ms": int((time.monotonic() - started) * 1000)}
        errors.append(f"{name}: {reason}")
        log.warning("AI provayder %s ishlamadi: %s", name, reason)

    raise AIUnavailable("; ".join(errors))


def complete_json(messages: list[dict], **kwargs) -> tuple[dict, AIResult]:
    """JSON javob kutadi. Model ```json ... ``` bilan o'rasa ham o'qiydi."""
    result = complete(messages, json_mode=True, **kwargs)
    raw = result.text.strip()
    if raw.startswith("```"):
        raw = raw.strip("`")
        raw = raw[raw.find("{"):]
    start, end = raw.find("{"), raw.rfind("}")
    if start < 0 or end < 0:
        raise AIUnavailable(f"{result.provider}: JSON qaytmadi")
    try:
        return json.loads(raw[start : end + 1]), result
    except json.JSONDecodeError as exc:
        raise AIUnavailable(f"{result.provider}: JSON xato") from exc


def reset_state():
    """Testlar uchun."""
    _cooldown.clear()
    _status.clear()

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
# provayder -> oxirgi ishlagan model; va endi mavjud bo'lmagan (404) modellar
_working_model: dict[str, str] = {}
_dead_models: set[tuple[str, str]] = set()
_discovered: dict[str, list[str]] = {}
# (provayder, model) -> qaysi vaqtgacha chetlab o'tiladi: bitta model band bo'lsa, boshqasi ishlashi mumkin
_model_cooldown: dict[tuple[str, str], float] = {}
MAX_BUSY_TRIES = 2  # bitta provayderda ko'pi bilan 2 ta modelni "band"/vaqt tugashi bilan sinaymiz
USER_AGENT = "Maxzan/1.0 (+https://github.com/sarvarbyte/maxzan)"
# /models ro'yxatidan avtomatik tanlashda chat uchun yaramaydigan modellar
_SKIP_WORDS = ("tts", "image", "audio", "live", "embed", "whisper", "guard", "safety", "orpheus", "code", "vl", "omni")
_PREFER = {
    "groq": ("gpt-oss-120b", "llama", "qwen", "gpt-oss"),
    "gemini": ("flash-latest", "flash-lite-latest", "flash"),
    "openrouter": ("gemma", "llama", "nemotron", "qwen", ":free"),
}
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
                "model": _working_model.get(p["name"]) or p["models"][0],
                "configured": bool(p.get("key")),
                "cooling_down": _cooldown.get(p["name"], 0) > now,
                "last_ok": st.get("ok"),
                "last_error": st.get("error"),
                "last_ms": st.get("ms"),
            }
        )
    return out


def _headers(provider: dict) -> dict:
    return {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {provider['key']}",
        # Groq Cloudflare orqali standart Python User-Agent'ni bloklaydi (1010 xatosi).
        "User-Agent": USER_AGENT,
        # OpenRouter ilovani tanishi uchun (ixtiyoriy sarlavhalar)
        "HTTP-Referer": "https://github.com/sarvarbyte/maxzan",
        "X-Title": "Maxzan",
    }


def _post(provider: dict, model: str, messages: list[dict], max_tokens: int, json_mode: bool) -> str:
    body = {
        "model": model,
        "messages": messages,
        "temperature": 0.3,
        "max_tokens": max_tokens,
    }
    if "gpt-oss" in model:
        body["reasoning_effort"] = "low"  # o'ylash qisqa bo'lsin: tezroq va limitni kam yeydi
    # OpenRouter'ning tekin modellari response_format'ni har doim ham qo'llamaydi; u yerda prompt yetarli.
    if json_mode and provider["name"] in ("groq", "gemini"):
        body["response_format"] = {"type": "json_object"}
    req = urllib.request.Request(provider["url"], data=json.dumps(body).encode(), headers=_headers(provider), method="POST")
    with urllib.request.urlopen(req, timeout=settings.AI_TIMEOUT_SECONDS) as resp:
        data = json.loads(resp.read().decode())
    text = (data.get("choices") or [{}])[0].get("message", {}).get("content") or ""
    if not text.strip():
        raise ValueError("bo'sh javob")
    return text


def _discover(provider: dict) -> list[str]:
    """Provayderning /models ro'yxatidan chat uchun mos modellarni topadi (bir marta, keyin xotirada)."""
    name = provider["name"]
    if name in _discovered:
        return _discovered[name]
    url = provider["url"].rsplit("/chat/completions", 1)[0] + "/models"
    found: list[str] = []
    try:
        req = urllib.request.Request(url, headers=_headers(provider))
        with urllib.request.urlopen(req, timeout=settings.AI_TIMEOUT_SECONDS) as resp:
            ids = [m.get("id", "").removeprefix("models/") for m in json.loads(resp.read().decode()).get("data", [])]
        ids = [i for i in ids if i and not any(w in i.lower() for w in _SKIP_WORDS)]
        if name == "openrouter":
            ids = [i for i in ids if i.endswith(":free")]
        for pref in _PREFER.get(name, ()):
            found += [i for i in ids if pref in i and i not in found]
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
        log.warning("%s: modellar ro'yxatini olib bo'lmadi: %s", name, exc)
    _discovered[name] = found[:5]
    return _discovered[name]


def _candidates(provider: dict) -> list[str]:
    name = provider["name"]
    order = [_working_model.get(name)] + list(provider.get("models") or [])
    seen, out = set(), []
    now = time.monotonic()
    for m in order:
        if m and m not in seen and (name, m) not in _dead_models and _model_cooldown.get((name, m), 0) <= now:
            seen.add(m)
            out.append(m)
    return out


def complete(messages: list[dict], *, max_tokens: int = 700, json_mode: bool = False) -> AIResult:
    """Provayderlarni navbat bilan sinaydi. Birinchi muvaffaqiyatli javobni qaytaradi.

    - Model yo'qolgan (404): shu provayderning keyingi modeli; ro'yxat tugasa, /models'dan topiladi.
    - Model band (429/5xx) yoki vaqt tugadi: o'sha model vaqtincha chetlanadi va shu provayderning
      keyingi modeli sinaladi (ko'pi bilan 2 ta). Shunda ham bo'lmasa, navbatdagi provayderga o'tiladi.
    - Kalit xato (401/403): darhol navbatdagi provayderga.
    """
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
        models = _candidates(provider)
        discovered = False
        busy_tries = 0
        reason = "model topilmadi"
        while models and busy_tries < MAX_BUSY_TRIES:
            model = models.pop(0)
            try:
                text = _post(provider, model, messages, max_tokens, json_mode)
            except urllib.error.HTTPError as exc:
                if exc.code == 404:  # model endi mavjud emas: keyingisini sinaymiz
                    _dead_models.add((name, model))
                    reason = f"{model}: 404"
                    if not models and not discovered:
                        discovered = True
                        models = [m for m in _discover(provider) if (name, m) not in _dead_models]
                    continue
                reason = f"HTTP {exc.code}"  # 429 band, 5xx server, 401/403 kalit
                if exc.code in (401, 403):
                    break  # kalit muammosi: boshqa model ham ishlamaydi
            except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError, json.JSONDecodeError) as exc:
                reason = type(exc).__name__
            else:
                ms = int((time.monotonic() - started) * 1000)
                _working_model[name] = model
                _status[name] = {"ok": True, "error": None, "ms": ms}
                return AIResult(text=text, provider=name, model=model, ms=ms)
            # Bu model band: uni vaqtincha chetlab, shu provayderning keyingi modelini sinaymiz.
            _model_cooldown[(name, model)] = time.monotonic() + settings.AI_COOLDOWN_SECONDS
            busy_tries += 1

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
    _working_model.clear()
    _dead_models.clear()
    _discovered.clear()
    _model_cooldown.clear()

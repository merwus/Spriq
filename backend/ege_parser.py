"""Bounded access to the project's existing public exam-source links.

No user-supplied URLs, cross-host redirects, proxy, CAPTCHA solver, or retries
after access denial. External source availability is independent of the local
training database. A reference link is not a claim that tasks were imported.
"""
from __future__ import annotations

import http.client
from html.parser import HTMLParser
import ipaddress
import json
import math
import queue
import re
import socket
import ssl
import threading
import time
from typing import Any
from urllib.parse import urljoin, urlsplit, urlunsplit

from ege_criteria import get_subject_meta
from ege_db import upsert_tasks

USER_AGENT = "SpriqEduBot/1.0 (+https://github.com/merwus/Spriq)"
REQUEST_TIMEOUT = 7.0
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
MAX_REDIRECTS = 2
CHUNK_BYTES = 64 * 1024
KOMPEGE_URL = "https://kompege.ru/api/v1/variant/kim/25000000"

SDAMGIA_HOSTS: dict[str, str] = {
    "russian": "rus-ege.sdamgia.ru",
    "math_prof": "math-ege.sdamgia.ru",
    "math_base": "mathb-ege.sdamgia.ru",
    "informatics": "inf-ege.sdamgia.ru",
    "physics": "phys-ege.sdamgia.ru",
    "chemistry": "chem-ege.sdamgia.ru",
    "biology": "bio-ege.sdamgia.ru",
    "history": "hist-ege.sdamgia.ru",
    "social": "soc-ege.sdamgia.ru",
    "geography": "geo-ege.sdamgia.ru",
    "literature": "lit-ege.sdamgia.ru",
    "english": "en-ege.sdamgia.ru",
}
SOURCE_HOSTS = frozenset({"kompege.ru", *SDAMGIA_HOSTS.values()})
INITIAL_URLS = frozenset({KOMPEGE_URL, *(f"https://{host}/" for host in SDAMGIA_HOSTS.values())})
_fetch_slots = threading.BoundedSemaphore(2)


class SourceFetchError(ValueError):
    """Fixed-source request was invalid, unavailable or exceeded its bounds."""


class SourceBlockedError(SourceFetchError):
    """Source denied automated access. Never attempt to bypass it."""


def _allowed_target(url: str, origin_host: str) -> bool:
    if type(url) is not str or len(url) > 2048 or any(ord(c) < 33 or ord(c) == 127 for c in url) or "\\" in url:
        return False
    try:
        # ASCII paths only; redirects must be URL-encoded by the source.
        url.encode("ascii")
        parsed = urlsplit(url)
        return (
            parsed.scheme == "https"
            and parsed.hostname in SOURCE_HOSTS
            and parsed.hostname == origin_host
            and parsed.username is None and parsed.password is None
            and parsed.port in (None, 443) and not parsed.fragment
            and parsed.path.startswith("/")
        )
    except (ValueError, UnicodeError):
        return False


def _public_ip(value: str) -> bool:
    try:
        ip = ipaddress.ip_address(value.split("%", 1)[0])
        if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
            ip = ip.ipv4_mapped
        return ip.is_global and not (
            ip.is_private or ip.is_loopback or ip.is_link_local
            or ip.is_multicast or ip.is_unspecified or ip.is_reserved
            or getattr(ip, "is_site_local", False)
            or getattr(ip, "sixtofour", None) is not None
            or getattr(ip, "teredo", None) is not None
        )
    except ValueError:
        return False


class _Deadline:
    """Hard request deadline, including DNS, redirects and slow response bodies."""
    def __init__(self) -> None:
        self.end = time.monotonic() + REQUEST_TIMEOUT
        self.lock = threading.Lock()
        self.sock: socket.socket | None = None
        self.stopped = False

    def remaining(self) -> float:
        value = self.end - time.monotonic()
        if self.stopped or value <= 0:
            raise TimeoutError("Source deadline exceeded")
        return value

    def register(self, sock: socket.socket) -> None:
        with self.lock:
            self.sock = sock
            try:
                self.remaining()
            except TimeoutError:
                self._close(sock)
                self.sock = None
                raise

    def release(self, sock: socket.socket) -> None:
        with self.lock:
            if self.sock is sock:
                self.sock = None

    @staticmethod
    def _close(sock: socket.socket) -> None:
        try:
            sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        try:
            sock.close()
        except OSError:
            pass

    def stop(self) -> None:
        with self.lock:
            self.stopped = True
            if self.sock is not None:
                self._close(self.sock)
                self.sock = None


def _connect_public(host: str, deadline: _Deadline) -> ssl.SSLSocket:
    # Validate all resolved endpoints before connecting, then connect to the
    # already-validated numeric address. No second hostname lookup, DNS
    # rebinding, implicit proxy or local/private destination is allowed.
    deadline.remaining()
    addresses = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    deadline.remaining()
    if not addresses or any(not _public_ip(item[4][0]) for item in addresses):
        raise SourceFetchError("Source did not resolve exclusively to public addresses")
    context = ssl.create_default_context()
    last_error = None
    for family, socktype, proto, _, sockaddr in addresses[:8]:
        sock = socket.socket(family, socktype, proto)
        tls = None
        try:
            deadline.register(sock)
            sock.settimeout(deadline.remaining())
            sock.connect(sockaddr)
            # TLS still validates the original allowlisted host certificate
            # and uses that hostname for SNI, not the numeric IP address.
            tls = context.wrap_socket(sock, server_hostname=host, do_handshake_on_connect=False)
            deadline.register(tls)
            tls.settimeout(deadline.remaining())
            tls.do_handshake()
            return tls
        except (OSError, ssl.SSLError) as exc:
            last_error = exc
            current = tls or sock
            deadline.release(current)
            current.close()
            deadline.remaining()
    raise SourceFetchError("Public HTTPS connection unavailable") from last_error


def _read_body(response: http.client.HTTPResponse, deadline: _Deadline) -> str:
    content_length = response.getheader("Content-Length")
    if content_length is not None and (
        not content_length.isascii() or not content_length.isdigit()
        or len(content_length) > 8 or int(content_length) > MAX_RESPONSE_BYTES
    ):
        raise SourceFetchError("Source body exceeds its size limit")
    if (response.getheader("Content-Encoding") or "identity").lower().strip() != "identity":
        # Request identity encoding and reject unexpected compressed data.
        raise SourceFetchError("Unexpected source content encoding")
    content_type = (response.getheader("Content-Type") or "").split(";", 1)[0].strip().lower()
    if content_type and content_type not in {"application/json", "text/html", "text/plain", "application/xhtml+xml"}:
        raise SourceFetchError("Unexpected source content type")
    body = bytearray()
    while True:
        deadline.remaining()
        chunk = response.read1(min(CHUNK_BYTES, MAX_RESPONSE_BYTES + 1 - len(body)))
        deadline.remaining()
        if not chunk:
            break
        body.extend(chunk)
        if len(body) > MAX_RESPONSE_BYTES:
            raise SourceFetchError("Source body exceeds its size limit")
    if content_length is not None and len(body) != int(content_length):
        raise SourceFetchError("Incomplete source response")
    return bytes(body).decode("utf-8", errors="strict")


def _request_once(url: str, origin_host: str, deadline: _Deadline) -> tuple[str | None, str | None]:
    if not _allowed_target(url, origin_host):
        raise SourceFetchError("Source URL not allowlisted")
    parsed = urlsplit(url)
    tls = _connect_public(origin_host, deadline)
    conn = http.client.HTTPSConnection(origin_host, port=443, timeout=deadline.remaining())
    conn.sock = tls
    response = None
    try:
        target = urlunsplit(("", "", parsed.path, parsed.query, ""))
        conn.request("GET", target, headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json, text/html, text/plain",
            "Accept-Encoding": "identity",
            "Connection": "close",
        })
        response = conn.getresponse()
        deadline.remaining()
        if response.status in {401, 403, 429, 451}:
            raise SourceBlockedError("Source denied automated access")
        if response.status in {301, 302, 303, 307, 308}:
            location = response.getheader("Location")
            if not location or len(location) > 2048:
                raise SourceFetchError("Invalid source redirect")
            target_url = urljoin(url, location)
            if not _allowed_target(target_url, origin_host):
                raise SourceFetchError("Source redirect not allowlisted")
            return target_url, None
        if response.status != 200:
            raise SourceFetchError("Source returned a non-success status")
        return None, _read_body(response, deadline)
    finally:
        if response is not None:
            response.close()
        conn.close()
        deadline.release(tls)
        tls.close()


def _download(url: str, deadline: _Deadline) -> str:
    host = urlsplit(url).hostname
    assert host is not None
    for _ in range(MAX_REDIRECTS + 1):
        next_url, body = _request_once(url, host, deadline)
        if body is not None:
            return body
        if next_url is None or not _allowed_target(next_url, host):
            raise SourceFetchError("Invalid source redirect")
        url = next_url
    raise SourceFetchError("Source redirect limit exceeded")


def _fetch_url(url: str) -> str:
    if type(url) is not str or url not in INITIAL_URLS:
        raise SourceFetchError("Initial source URL not allowlisted")
    if not _fetch_slots.acquire(blocking=False):
        raise SourceFetchError("Source fetch capacity is busy")
    deadline = _Deadline()
    result: queue.Queue = queue.Queue(maxsize=1)

    def work() -> None:
        try:
            result.put((True, _download(url, deadline)))
        except Exception as exc:
            result.put((False, exc))
        finally:
            _fetch_slots.release()

    # getaddrinfo and slow HTTP headers cannot bypass the caller's wall-clock
    # budget. Closing the registered socket also interrupts a timed-out read.
    # A stalled OS DNS resolution occupies one of two bounded worker slots.
    worker = threading.Thread(target=work, daemon=True, name="spriq-egesource")
    try:
        worker.start()
    except Exception:
        _fetch_slots.release()
        raise
    try:
        success, value = result.get(timeout=deadline.remaining())
        if not success:
            if isinstance(value, SourceBlockedError):
                raise value
            raise SourceFetchError("Source unavailable or rejected") from value
        return value
    except queue.Empty as exc:
        raise TimeoutError("Source deadline exceeded") from exc
    finally:
        deadline.stop()


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.hidden = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in {"script", "style"}:
            self.hidden += 1
        elif tag in {"br", "p", "div", "li", "tr"}:
            self.parts.append(" ")

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style"} and self.hidden:
            self.hidden -= 1
        elif tag in {"p", "div", "li", "tr"}:
            self.parts.append(" ")

    def handle_data(self, data: str) -> None:
        if not self.hidden:
            self.parts.append(data)


def _strip_html(raw: str) -> str:
    parser = _TextExtractor()
    parser.feed(raw)
    parser.close()
    return " ".join("".join(parser.parts).split())


def _blocked(raw: str) -> bool:
    check = raw[:100_000].casefold()
    return any(s in check for s in ("captcha", "ddos", "challenge-platform", "verify you are human", "проверка браузера"))


def _report(source: str, url: str, status: str, added: int, message: str, **extra: Any) -> dict[str, Any]:
    return {"source": source, "url": url, "status": status, "added": added, "message": message, **extra}


def _parse_kompege_records(data: Any) -> list[dict[str, Any]]:
    tasks = data.get("tasks") if isinstance(data, dict) else None
    if not isinstance(tasks, list):
        return []
    parsed: list[dict[str, Any]] = []
    ids: set[str] = set()
    for task in tasks[:10]:
        if not isinstance(task, dict):
            continue
        raw_text = task.get("text")
        if not isinstance(raw_text, str) or not 1 <= len(raw_text) <= 16_000:
            continue
        # The local record is text-only; never silently truncate a task or
        # import an answer with missing diagrams, download files or embeds.
        if re.search(r"<\s*(?:img|svg|math|iframe|video|audio|object|canvas|table|a)\b", raw_text, re.I):
            continue
        if re.search(r"(?:\bфайл[аеы]?\b|\bрисунк[аеу]?\b|\bтаблиц[аеуы]\b)", raw_text, re.I):
            continue
        num_raw = task.get("number")
        if isinstance(num_raw, bool) or not isinstance(num_raw, (int, str)) or not re.fullmatch(r"\d{1,2}", str(num_raw)):
            continue
        num = int(num_raw)
        if not 1 <= num <= 27:
            continue
        tid_raw = task.get("taskId")
        if isinstance(tid_raw, bool) or not isinstance(tid_raw, (int, str)) or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", str(tid_raw)):
            continue
        tid = f"kompege_{tid_raw}"
        if tid in ids:
            continue
        key_raw = task.get("key")
        if isinstance(key_raw, bool) or not isinstance(key_raw, (str, int, float)):
            continue
        if isinstance(key_raw, float) and not math.isfinite(key_raw):
            continue
        key = str(key_raw).strip()
        text = _strip_html(raw_text)
        if not 10 <= len(text) <= 1200 or not 1 <= len(key) <= 150 or any(ord(c) < 32 for c in key):
            continue
        # Year is source metadata, not the date of sync. 0 is an explicit
        # unknown-year sentinel in these imported legacy records.
        year_raw = task.get("year", data.get("year"))
        year = int(year_raw) if isinstance(year_raw, (str, int)) and re.fullmatch(r"20\d{2}", str(year_raw)) else 0
        ids.add(tid)
        parsed.append({
            "id": tid,
            "subject": "informatics",
            "task_number": num,
            "part": 1,
            "year": year,
            "source_name": "КЕГЭ (сайт А. Кабанова, публичный вариант)",
            "source_url": KOMPEGE_URL,
            "topic": f"Задание №{num} (КЕГЭ)",
            "prompt": text,
            "options": None,
            "correct_answer": key,
            "numeric_answer": key if re.fullmatch(r"-?\d+(?:[.,]\d+)?", key) else None,
            "solution_text": f"Эталон ответа из публичного источника: {key}. Развёрнутое решение не предоставлено.",
            "max_points": 2 if num in (26, 27) else 1,
            "criteria_key": None,
        })
    return parsed


def _try_parse_kompege() -> dict[str, Any]:
    source = "КЕГЭ (сайт А. Кабанова)"
    try:
        raw = _fetch_url(KOMPEGE_URL)
        if _blocked(raw):
            raise SourceBlockedError("Challenge response")
        parsed = _parse_kompege_records(json.loads(raw))
        if not parsed:
            return _report(source, KOMPEGE_URL, "empty", 0, "Не найдены корректные самодостаточные текстовые задания; локальная база сохранена.")
        added = upsert_tasks(parsed)
        unknown = sum(t["year"] == 0 for t in parsed)
        return _report(source, KOMPEGE_URL, "ok", added, f"Новых заданий: {added}. Пригодных записей в ответе: {len(parsed)}.", recordsFound=len(parsed), unknownYearCount=unknown)
    except SourceBlockedError:
        return _report(source, KOMPEGE_URL, "blocked", 0, "Источник ограничил автоматический доступ; сбор остановлен без обхода проверки.")
    except (SourceFetchError, TimeoutError, OSError, json.JSONDecodeError, UnicodeError, RecursionError):
        return _report(source, KOMPEGE_URL, "unreachable", 0, "Источник недоступен либо ответ не соответствует ограничениям. Используется локальная база.")


def _try_parse_sdamgia(subject_id: str) -> dict[str, Any]:
    host = SDAMGIA_HOSTS.get(subject_id)
    if not host:
        return _report("РЕШУ ЕГЭ", "https://sdamgia.ru/", "skipped", 0, "Прямой источник для этого предмета не настроен.")
    url = f"https://{host}/"
    try:
        raw = _fetch_url(url)
        if _blocked(raw):
            raise SourceBlockedError("Challenge response")
        variant_ids = list(dict.fromkeys(re.findall(r"test\?id=(\d{1,12})(?!\d)", raw)))[:3]
        return _report(
            "РЕШУ ЕГЭ", url, "ok", 0,
            f"Источник доступен. Найдено ссылок: {len(variant_ids)}. Задания не импортировались.",
            variantsFound=[f"https://{host}/test?id={vid}" for vid in variant_ids],
        )
    except SourceBlockedError:
        return _report("РЕШУ ЕГЭ", url, "blocked", 0, "Источник ограничил автоматический доступ; сбор остановлен без обхода проверки.")
    except (SourceFetchError, TimeoutError, OSError, UnicodeError):
        return _report("РЕШУ ЕГЭ", url, "unreachable", 0, "Источник недоступен либо ответ не соответствует ограничениям. Используется локальная база.")


def sync_subject_sources(subject_id: str) -> dict[str, Any]:
    if not get_subject_meta(subject_id):
        return {"ok": False, "error": "Неизвестный предмет", "reports": []}
    reports = []
    if subject_id == "informatics":
        reports.append(_try_parse_kompege())
    reports.append(_try_parse_sdamgia(subject_id))
    # Existing reference-only resources: no new aggregator or scraped tasks.
    reports.extend([
        _report("Школково", "https://shkolkovo.online/", "reference", 0, "Ссылка на каталог; задания автоматически не импортировались."),
        _report("NeoFamily", "https://neofamily.ru/", "reference", 0, "Ссылка на каталог; задания автоматически не импортировались."),
    ])
    if subject_id in ("informatics", "math_prof", "math_base"):
        reports.append(_report("Яндекс Учебник", "https://education.yandex.ru/ege", "reference", 0, "Ссылка на тренировочные материалы; автоматический импорт отсутствует."))
    reports.append(_report("ФИПИ", "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory", "reference", 0, "Официальные демоверсии, спецификации и кодификаторы. Проверьте год и актуальную редакцию на сайте."))
    return {"ok": True, "subject": subject_id, "totalAdded": sum(int(r["added"]) for r in reports), "reports": reports}

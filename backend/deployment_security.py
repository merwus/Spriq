"""Deployment trust boundary. No model loads, database access or network on import."""
from __future__ import annotations

import ipaddress
import os
import re
from dataclasses import dataclass
from typing import Mapping
from urllib.parse import urlsplit


Origin = tuple[str, str, int]
_DOMAIN_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\Z", re.ASCII)


def origin_tuple(value: str) -> Origin | None:
    """Parse a serialized HTTP Origin/authority, not a URL with path or credentials."""
    if not value or not value.isascii() or any(ord(c) < 33 or ord(c) == 127 for c in value):
        return None
    if any(c in value for c in "\\,?#@%"):
        return None
    try:
        parts = urlsplit(value)
        if parts.scheme not in {"https", "http"} or not parts.netloc or parts.path:
            return None
        # Reject empty ports and trailing junk after an IPv6 bracket; urlsplit
        # intentionally accepts some of these as general-purpose URL syntax.
        authority = parts.netloc
        if not re.fullmatch(r"(?:\[[a-fA-F0-9:.]+\]|[A-Za-z0-9.-]+)(?::[0-9]{1,5})?", authority):
            return None
        host = (parts.hostname or "").lower()
        if authority.startswith("["):
            host = str(ipaddress.IPv6Address(host))
        elif len(host) > 253 or not all(_DOMAIN_LABEL.fullmatch(label) for label in host.split(".")):
            return None
        port = parts.port
        if port == 0:
            return None
        return parts.scheme, host, port if port is not None else (443 if parts.scheme == "https" else 80)
    except (ValueError, UnicodeError):
        return None


@dataclass(frozen=True)
class DeploymentSecurity:
    production: bool
    public_origin: Origin | None
    secure_cookies: bool

    @property
    def cookie_name(self) -> str:
        # Browsers guarantee this name has Secure + Path=/ and no Domain attribute.
        return "__Host-spriq_session" if self.production else "spriq_session"


def read_config(env: Mapping[str, str]) -> DeploymentSecurity:
    mode = env.get("SPRIQ_ENV", "development").strip().lower()
    if mode not in {"development", "production"}:
        raise ValueError("SPRIQ_ENV must be development or production")
    production = mode == "production"
    raw_origin = env.get("SPRIQ_PUBLIC_ORIGIN", "")
    target = origin_tuple(raw_origin)
    if production and (not target or target[0] != "https"):
        raise ValueError("Production requires one canonical HTTPS SPRIQ_PUBLIC_ORIGIN without a path")
    cookie_flag = env.get("SPRIQ_COOKIE_SECURE", "true" if production else "false").strip().lower()
    if cookie_flag not in {"true", "1", "yes", "false", "0", "no"}:
        raise ValueError("Invalid SPRIQ_COOKIE_SECURE")
    secure = cookie_flag in {"true", "1", "yes"}
    if production and not secure:
        raise ValueError("Production requires secure session cookies")
    if production and "*" in {v.strip() for v in env.get("FORWARDED_ALLOW_IPS", "").split(",")}:
        raise ValueError("Production must trust only the actual private reverse proxy, never *")
    return DeploymentSecurity(production, target if production else None, secure)


CONFIG = read_config(os.environ)

import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from functools import wraps

from flask import jsonify, request

# CLOUDFLARE TURNSTILE (human check)
# 1. The browser shows the Turnstile box and gets a one-time token.
# 2. /verify-human sends that token to Cloudflare to confirm it.
# 3. If Cloudflare says it is a real person, we hand back a signed
#    "human pass" that is valid for PASS_MINUTES, so the user is not
#    asked again on every click.
# 4. /analyze, /upload and /chat refuse requests without a valid pass.
#
# Turned on by the TURNSTILE_SECRET_KEY environment variable.
# Without it (e.g. local development) the check is skipped.

SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
PASS_HEADER = "X-Human-Pass"
PASS_MINUTES = 30


def _secret():
    return os.environ.get("TURNSTILE_SECRET_KEY", "")


def enabled():
    return bool(_secret())


def _signing_key():
    # Derived from the Turnstile secret, so no extra setting is needed
    return hashlib.sha256(("careerlens-human-pass:" + _secret()).encode()).digest()


def _sign(expires):
    return hmac.new(_signing_key(), str(expires).encode(), hashlib.sha256).hexdigest()


def issue_pass():
    expires = int(time.time()) + PASS_MINUTES * 60
    return f"{expires}.{_sign(expires)}", expires


def pass_is_valid(value):
    try:
        expires_text, signature = value.split(".", 1)
        expires = int(expires_text)
    except (AttributeError, ValueError):
        return False

    if expires < time.time():
        return False

    # Constant-time comparison, so the signature cannot be guessed byte by byte
    return hmac.compare_digest(signature, _sign(expires))


def verify_token(token):
    """Asks Cloudflare whether the Turnstile token is genuine."""
    body = urllib.parse.urlencode({"secret": _secret(), "response": token}).encode()

    try:
        with urllib.request.urlopen(SITEVERIFY_URL, data=body, timeout=10) as response:
            result = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError):
        return False

    return result.get("success") is True


def require_human(view):
    """Decorator: the request must carry a valid human pass."""
    @wraps(view)
    def wrapper(*args, **kwargs):
        if enabled() and not pass_is_valid(request.headers.get(PASS_HEADER, "")):
            return jsonify({
                "error": "Please complete the human check above and try again",
                "code": "human_check"
            }), 403
        return view(*args, **kwargs)

    return wrapper

import os
import re

from pypdf import PdfReader
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from werkzeug.exceptions import HTTPException
from nlp_engine import analyze_profile
from advisor import AdvisorError, MAX_MESSAGE_LENGTH, ask_advisor
import turnstile


# Secrets (like GEMINI_API_KEY) are read from environment variables.
# For local runs they can be kept in backend/.env, which git ignores.
def load_env_file():
    env_path = os.path.join(os.path.dirname(__file__), ".env")
    if not os.path.exists(env_path):
        return
    with open(env_path, encoding="utf-8") as env_file:
        for line in env_file:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip().strip('"'))


load_env_file()

app = Flask(__name__)

# ---------------------------------------------------------------
# SECURITY 1: CORS lock
# Only our own frontend may call this API from a browser.
# Extra origins can be added with the ALLOWED_ORIGINS env variable
# (comma separated), so no address is hard-wired for good.
# ---------------------------------------------------------------
DEFAULT_ORIGINS = [
    "https://careerlens-seven.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("ALLOWED_ORIGINS", ",".join(DEFAULT_ORIGINS)).split(",")
    if origin.strip()
]
CORS(app, origins=ALLOWED_ORIGINS, methods=["GET", "POST"])

# ---------------------------------------------------------------
# SECURITY 2: Rate limiting
# Each IP address gets a fixed number of requests per minute,
# so nobody can flood the server.
# ---------------------------------------------------------------
limiter = Limiter(
    get_remote_address,
    app=app,
    default_limits=["60 per minute"],
    storage_uri="memory://",
)

# ---------------------------------------------------------------
# SECURITY 3: Upload size limit
# Flask rejects any request body over 2 MB before reading it.
# ---------------------------------------------------------------
MAX_UPLOAD_MB = 2
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_MB * 1024 * 1024

# ---------------------------------------------------------------
# SECURITY 5: Input validation
# Text is limited in length and cleaned of control characters.
# ---------------------------------------------------------------
MAX_TEXT_LENGTH = 5000
CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def clean_text(text):
    # Removes invisible control characters and extra spaces
    return CONTROL_CHARS.sub(" ", text).strip()


# ---------------------------------------------------------------
# SECURITY 6: Security headers on every response
# ---------------------------------------------------------------
@app.after_request
def add_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


# Errors are always sent back as short JSON messages,
# so no internal details leak to the user
@app.errorhandler(413)
def too_large(_error):
    return jsonify({"error": f"File too large. Maximum size is {MAX_UPLOAD_MB} MB"}), 413


@app.errorhandler(429)
def too_many_requests(_error):
    return jsonify({"error": "Too many requests. Please wait a minute and try again"}), 429


@app.errorhandler(HTTPException)
def http_error(error):
    return jsonify({"error": error.description}), error.code


@app.errorhandler(Exception)
def server_error(_error):
    return jsonify({"error": "Something went wrong. Please try again"}), 500


# Home API
@app.route("/")
def home():
    return jsonify({
        "message": "CareerLens Backend is running!"
    })


# SECURITY 7: Cloudflare Turnstile human check
# The browser sends the Turnstile token here once; Cloudflare confirms
# it and the user gets a 30 minute "human pass" (see turnstile.py)
@app.route("/verify-human", methods=["POST"])
@limiter.limit("10 per minute")
def verify_human():
    if not turnstile.enabled():
        return jsonify({"pass": "", "expires": 0, "enabled": False})

    data = request.get_json(silent=True) or {}
    token = data.get("token", "") if isinstance(data, dict) else ""

    if not isinstance(token, str) or not token or len(token) > 2048:
        return jsonify({"error": "Human check is missing. Please try again"}), 400

    if not turnstile.verify_token(token):
        return jsonify({"error": "Human check failed. Please try again"}), 403

    human_pass, expires = turnstile.issue_pass()
    return jsonify({"pass": human_pass, "expires": expires, "enabled": True})


# Career analysis API
@app.route("/analyze", methods=["POST"])
@limiter.limit("30 per minute")
@turnstile.require_human
def analyze():
    data = request.get_json(silent=True) or {}
    text = data.get("text", "") if isinstance(data, dict) else ""

    if not isinstance(text, str) or not text.strip():
        return jsonify({"error": "Please enter your skills"}), 400

    if len(text) > MAX_TEXT_LENGTH:
        return jsonify({
            "error": f"Text is too long. Maximum is {MAX_TEXT_LENGTH} characters"
        }), 400

    return jsonify(analyze_profile(clean_text(text)))


# Resume upload API
@app.route("/upload", methods=["POST"])
@limiter.limit("10 per minute")
@turnstile.require_human
def upload_resume():

    file = request.files.get("resume")

    if not file or not file.filename.lower().endswith(".pdf"):
        return jsonify({"error": "Upload a PDF resume"}), 400

    # SECURITY 4: Real file check
    # Every real PDF starts with the bytes "%PDF-".
    # A renamed file (e.g. virus.exe -> resume.pdf) fails here.
    if file.stream.read(5) != b"%PDF-":
        return jsonify({"error": "This file is not a real PDF"}), 400
    file.stream.seek(0)

    # The resume is only read in memory and never saved to disk
    try:
        reader = PdfReader(file)

        if reader.is_encrypted:
            return jsonify({"error": "Password-protected PDFs are not supported"}), 400

        if len(reader.pages) > 10:
            return jsonify({"error": "Resume is too long. Maximum is 10 pages"}), 400

        text = " ".join(
            page.extract_text() or ""
            for page in reader.pages
        )

    except Exception:
        return jsonify({"error": "Unable to read PDF"}), 400

    text = clean_text(text)[:MAX_TEXT_LENGTH * 4]

    if not text:
        return jsonify({"error": "No text found in resume"}), 400

    return jsonify(analyze_profile(text))


# AI Career Advisor API
# Answers the user's career questions using their own analysis
@app.route("/chat", methods=["POST"])
@limiter.limit("10 per minute")
@turnstile.require_human
def chat():
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        data = {}

    message = data.get("message", "")

    if not isinstance(message, str) or not message.strip():
        return jsonify({"error": "Please type a question"}), 400

    if len(message) > MAX_MESSAGE_LENGTH:
        return jsonify({
            "error": f"Question is too long. Maximum is {MAX_MESSAGE_LENGTH} characters"
        }), 400

    try:
        reply = ask_advisor(
            clean_text(message),
            data.get("history", []),
            data.get("analysis"),
        )
    except AdvisorError as error:
        return jsonify({"error": str(error)}), 503

    return jsonify({"reply": reply})


if __name__ == "__main__":
    app.run(port=5000)

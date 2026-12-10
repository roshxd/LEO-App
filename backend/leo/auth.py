"""
Firebase ID token verification (Report Section 3.7 Security).

Every API call from the app carries "Authorization: Bearer <Firebase ID token>".
When FIREBASE_CREDENTIALS points to a service account JSON file, the token is
verified with firebase-admin before the request is processed. Without it the
backend runs in local development mode and accepts requests.
"""
import os
from functools import wraps

from flask import g, jsonify, request

_app = None
_checked = False


def _firebase():
    global _app, _checked
    if _checked:
        return _app
    _checked = True
    path = os.environ.get("FIREBASE_CREDENTIALS")
    if path and os.path.exists(path):
        import firebase_admin
        from firebase_admin import credentials

        _app = firebase_admin.initialize_app(credentials.Certificate(path))
    return _app


def auth_mode():
    return "firebase" if _firebase() else "local-dev"


def require_auth(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        app = _firebase()
        if app is None:
            g.uid = "local-dev"
            return view(*args, **kwargs)
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return jsonify({"error": "Missing sign-in token"}), 401
        from firebase_admin import auth

        try:
            g.uid = auth.verify_id_token(header[7:], app=app)["uid"]
        except Exception:  # noqa: BLE001 - any verification failure is a 401
            return jsonify({"error": "Invalid or expired sign-in token"}), 401
        return view(*args, **kwargs)

    return wrapper

import io
import json
from contextlib import closing
from pathlib import Path
import sqlite3
import tempfile
import unittest
from urllib.parse import urlencode
from wsgiref.util import setup_testing_defaults

from server import MAX_BODY_BYTES, create_app


class QuoteServerTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.dist = self.root / "dist"
        self.dist.mkdir()
        (self.dist / "index.html").write_text("<h1>Iron Forge</h1>", encoding="utf-8")
        (self.dist / "privacy.html").write_text("<h1>Privacidade</h1>", encoding="utf-8")
        self.database = self.root / "private" / "quotes.sqlite3"
        self.app = create_app(self.dist, self.database)
        self.quote = {
            "name": "Mariana Rocha",
            "email": "mariana@example.com",
            "interest": "Anilhas",
            "profile": "Academia",
            "city": "São Paulo",
            "details": "Cinco pares",
            "configuration": "Anilha · 20 kg · Ferro natural",
        }

    def request(self, path, method="GET", body=b"", content_type="application/json", **headers):
        environ = {
            "REQUEST_METHOD": method,
            "PATH_INFO": path,
            "wsgi.input": io.BytesIO(body),
            "CONTENT_TYPE": content_type,
            "CONTENT_LENGTH": str(len(body)),
            **headers,
        }
        setup_testing_defaults(environ)
        capture = {}

        def start_response(status, response_headers):
            capture["status"] = int(status.split()[0])
            capture["headers"] = dict(response_headers)

        result = self.app(environ, start_response)
        try:
            return capture["status"], capture["headers"], b"".join(result)
        finally:
            close = getattr(result, "close", None)
            if close:
                close()

    def post_quote(self, **overrides):
        return self.request("/api/orcamentos", "POST", json.dumps(self.quote | overrides).encode())

    def rows(self):
        with closing(sqlite3.connect(self.database)) as connection:
            connection.row_factory = sqlite3.Row
            return connection.execute("SELECT * FROM quotes").fetchall()

    def test_json_quote_is_persisted_with_private_protocol(self):
        status, headers, body = self.post_quote()
        self.assertEqual(status, 201)
        self.assertEqual(headers["Cache-Control"], "no-store")
        payload = json.loads(body)
        self.assertEqual(set(payload), {"id"})
        self.assertRegex(payload["id"], r"^IF-[A-F0-9]{16}$")
        quote, = self.rows()
        self.assertEqual(quote["id"], payload["id"])
        for field, value in self.quote.items():
            self.assertEqual(quote[field], value)
        self.assertEqual(self.database.stat().st_mode & 0o777, 0o600)

    def test_html_form_returns_a_confirmation_without_personal_data(self):
        status, headers, body = self.request(
            "/api/orcamentos", "POST", urlencode(self.quote).encode(), "application/x-www-form-urlencoded"
        )
        self.assertEqual(status, 201)
        self.assertIn("text/html", headers["Content-Type"])
        self.assertIn(self.rows()[0]["id"].encode(), body)
        self.assertNotIn(self.quote["email"].encode(), body)

    def test_invalid_and_spam_submissions_leave_database_empty(self):
        for invalid in (
            {"email": "inválido"},
            {"details": "a" * 1001},
            {"name": "  "},
            {"name": "\udfff"},
            {"interest": ""},
            {"website": "https://example.com"},
        ):
            with self.subTest(invalid=invalid):
                self.assertEqual(self.post_quote(**invalid)[0], 400)
        self.assertEqual(self.request("/api/orcamentos", "POST", b"x" * (MAX_BODY_BYTES + 1))[0], 413)
        self.assertEqual(self.request("/api/orcamentos", "POST", b"spam", "text/plain")[0], 415)
        self.assertEqual(self.request("/api/orcamentos", "POST", b"{}", HTTP_SEC_FETCH_SITE="cross-site")[0], 403)
        self.assertEqual(self.rows(), [])

    def test_unconfigured_site_serves_pages_and_declines_submissions(self):
        self.app = create_app(self.dist)
        self.assertEqual(json.loads(self.request("/api/status")[2]), {"receives_quotes": False})
        self.assertEqual(self.post_quote()[0], 503)
        self.assertIn(b"Iron Forge", self.request("/")[2])
        self.assertIn(b"Privacidade", self.request("/privacidade")[2])

    def test_lost_database_fails_without_creating_an_unprotected_file(self):
        self.database.unlink()
        with self.assertLogs("server", level="ERROR"):
            self.assertEqual(self.post_quote()[0], 503)
        self.assertFalse(self.database.exists())

    def test_static_routes_do_not_expose_database_or_hidden_files(self):
        (self.dist / "linked.sqlite3").symlink_to(self.database)
        (self.dist / ".local").write_text("privado")
        for url in ("/private/quotes.sqlite3", "/linked.sqlite3", "/.local", "/../private/quotes.sqlite3"):
            self.assertEqual(self.request(url)[0], 404)
        self.assertEqual(self.request("/", "HEAD")[2], b"")
        self.assertEqual(self.request("/api/orcamentos")[0], 405)
        with self.assertRaises(ValueError):
            create_app(self.dist, self.dist / "quotes.sqlite3")


if __name__ == "__main__":
    unittest.main()

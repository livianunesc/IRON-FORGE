"""WSGI server for the Iron Forge site and its optional quotation intake."""

import argparse
from contextlib import closing
from datetime import UTC, datetime
from html import escape
from http import HTTPStatus
import json
import logging
import mimetypes
import os
from pathlib import Path
import re
import secrets
import sqlite3
from urllib.parse import parse_qs
from wsgiref.simple_server import make_server
from wsgiref.util import FileWrapper


ROOT = Path(__file__).resolve().parent
MAX_BODY_BYTES = 32 * 1024
FIELD_LIMITS = {
    "name": 100,
    "email": 254,
    "interest": 100,
    "profile": 100,
    "city": 120,
    "details": 1000,
    "configuration": 500,
}
EMAIL_PATTERN = re.compile(r"[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+")
LOGGER = logging.getLogger(__name__)


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def initialize_database(location, static_root):
    database = Path(location).expanduser().resolve()
    if database.is_relative_to(static_root):
        raise ValueError("IRON_FORGE_QUOTES_DB deve ficar fora do diretório público.")

    database.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        fd = os.open(database, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        if not database.is_file() or database.stat().st_mode & 0o077:
            raise ValueError("O banco de orçamentos deve ser um arquivo de acesso privado (0600).")
    else:
        os.close(fd)

    database_uri = database.as_uri() + "?mode=rw"
    with closing(sqlite3.connect(database_uri, uri=True)) as connection, connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS quotes (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                interest TEXT NOT NULL,
                profile TEXT NOT NULL,
                city TEXT NOT NULL,
                details TEXT NOT NULL,
                configuration TEXT NOT NULL
            )
        """)
    return database_uri


def read_quote(environ, is_form):
    if environ.get("HTTP_SEC_FETCH_SITE") == "cross-site":
        raise RequestError(403, "Abra o formulário no site da Iron Forge para enviar a solicitação.")
    content_type = environ.get("CONTENT_TYPE", "").split(";", 1)[0].strip().lower()
    if content_type != "application/json" and not is_form:
        raise RequestError(415, "Formato de solicitação não suportado.")

    try:
        length = int(environ.get("CONTENT_LENGTH") or 0)
    except ValueError:
        length = 0
    if length <= 0:
        raise RequestError(400, "A solicitação está vazia ou é inválida.")
    if length > MAX_BODY_BYTES:
        raise RequestError(413, "A solicitação excedeu o tamanho permitido.")

    try:
        body = environ["wsgi.input"].read(length)
        if len(body) != length:
            raise ValueError("Incomplete request")
        text = body.decode("utf-8")
        if is_form:
            fields = parse_qs(text, keep_blank_values=True, max_num_fields=16, errors="strict")
            if any(len(values) != 1 for values in fields.values()):
                raise ValueError("Duplicate field")
            payload = {name: values[0] for name, values in fields.items()}
        else:
            payload = json.loads(text)
    except (ValueError, RecursionError):
        raise RequestError(400, "Os dados da solicitação são inválidos.") from None

    if not isinstance(payload, dict) or payload.get("website"):
        raise RequestError(400, "Não foi possível validar a solicitação.")

    quote = {}
    for field, limit in FIELD_LIMITS.items():
        value = payload.get(field, "")
        if not isinstance(value, str) or len(value) > limit or "\x00" in value:
            raise RequestError(400, "Confira os campos e respeite os limites do formulário.")
        try:
            value.encode("utf-8")
        except UnicodeEncodeError:
            raise RequestError(400, "O formulário contém caracteres inválidos.") from None
        quote[field] = value.strip()

    if len(quote["name"]) < 2 or not EMAIL_PATTERN.fullmatch(quote["email"]) or not quote["interest"]:
        raise RequestError(400, "Informe seu nome, um e-mail válido e o equipamento de interesse.")
    return quote


def save_quote(database_uri, quote):
    protocol = "IF-" + secrets.token_hex(8).upper()
    with closing(sqlite3.connect(database_uri, timeout=5, uri=True)) as connection, connection:
        connection.execute(
            """INSERT INTO quotes (id, created_at, name, email, interest, profile, city, details, configuration)
               VALUES (:id, :created_at, :name, :email, :interest, :profile, :city, :details, :configuration)""",
            {"id": protocol, "created_at": datetime.now(UTC).isoformat(timespec="seconds"), **quote},
        )
    return protocol


def response(start_response, status, content_type, body, headers=()):
    start_response(f"{status} {HTTPStatus(status).phrase}", [
        ("Content-Type", content_type),
        ("Content-Length", str(len(body))),
        ("Cache-Control", "no-store"),
        ("X-Content-Type-Options", "nosniff"),
        ("Referrer-Policy", "strict-origin-when-cross-origin"),
        *headers,
    ])
    return [body]


def json_response(start_response, status, payload, headers=()):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    return response(start_response, status, "application/json; charset=utf-8", body, headers)


def form_response(start_response, status, title, message):
    body = f"""<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} | Iron Forge</title></head>
<body><main><h1>{escape(title)}</h1><p>{escape(message)}</p>
<p><a href="/#orcamento">Voltar para o site da Iron Forge</a></p></main></body>
</html>""".encode("utf-8")
    return response(start_response, status, "text/html; charset=utf-8", body)


def serve_file(environ, start_response, static_root, path):
    if environ["REQUEST_METHOD"] not in ("GET", "HEAD"):
        return response(start_response, 405, "text/plain; charset=utf-8", b"Metodo nao suportado.",
                        [("Allow", "GET, HEAD")])
    relative = {"/": "index.html", "/privacidade": "privacy.html"}.get(path, path.lstrip("/"))
    parts = relative.split("/")
    if any(part.startswith(".") or not part or "\x00" in part for part in parts):
        return response(start_response, 404, "text/plain; charset=utf-8", b"Pagina nao encontrada.")

    try:
        file_path = (static_root / relative).resolve()
        if (not file_path.is_relative_to(static_root)
                or any(part.startswith(".") for part in file_path.relative_to(static_root).parts)
                or not file_path.is_file()):
            raise FileNotFoundError
        file = file_path.open("rb")
    except (OSError, RuntimeError):
        return response(start_response, 404, "text/plain; charset=utf-8", b"Pagina nao encontrada.")

    content_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
    if content_type.startswith("text/"):
        content_type += "; charset=utf-8"
    start_response("200 OK", [
        ("Content-Type", content_type),
        ("Content-Length", str(os.fstat(file.fileno()).st_size)),
        ("X-Content-Type-Options", "nosniff"),
        ("Referrer-Policy", "strict-origin-when-cross-origin"),
    ])
    if environ["REQUEST_METHOD"] == "HEAD":
        file.close()
        return []
    return FileWrapper(file)


def create_app(static_dir=ROOT / "dist", database_path=None):
    static_root = Path(static_dir).resolve()
    database_uri = initialize_database(database_path, static_root) if database_path else None

    def app(environ, start_response):
        path = environ.get("PATH_INFO", "/")
        method = environ["REQUEST_METHOD"]
        if path == "/api/status":
            if method != "GET":
                return json_response(start_response, 405, {"error": "Método não suportado."}, [("Allow", "GET")])
            return json_response(start_response, 200, {"receives_quotes": database_uri is not None})
        if path != "/api/orcamentos":
            return serve_file(environ, start_response, static_root, path)
        if method != "POST":
            return json_response(start_response, 405, {"error": "Método não suportado."}, [("Allow", "POST")])

        is_form = environ.get("CONTENT_TYPE", "").split(";", 1)[0].strip().lower() == "application/x-www-form-urlencoded"
        status = 201
        title = "Solicitação recebida"
        try:
            if database_uri is None:
                raise RequestError(503, "O recebimento de orçamentos está indisponível neste momento.")
            protocol = save_quote(database_uri, read_quote(environ, is_form))
        except RequestError as error:
            status = error.status
            message = str(error)
        except sqlite3.Error:
            LOGGER.error("Não foi possível gravar uma solicitação de orçamento no SQLite.")
            status = 503
            message = "Não foi possível gravar a solicitação. Tente novamente em alguns instantes."
        else:
            if not is_form:
                return json_response(start_response, status, {"id": protocol})
            message = f"Guarde seu protocolo de orçamento {protocol}."

        if is_form:
            return form_response(start_response, status, title if status == 201 else "Solicitação não enviada", message)
        return json_response(start_response, status, {"error": message})

    return app


application = create_app(database_path=os.getenv("IRON_FORGE_QUOTES_DB"))


def main():
    parser = argparse.ArgumentParser(description="Inicia o servidor local da Iron Forge.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=5000)
    args = parser.parse_args()
    if not (ROOT / "dist" / "index.html").is_file():
        parser.error("Execute npm run build para gerar dist/index.html antes de iniciar o servidor.")
    try:
        server = make_server(args.host, args.port, application)
    except OSError as error:
        parser.error(f"Não foi possível iniciar em {args.host}:{args.port} ({error.strerror}). Use --port para escolher outra porta.")

    with server:
        url_host = "127.0.0.1" if args.host == "0.0.0.0" else args.host
        print(f"Abra http://{url_host}:{server.server_port} no navegador. Pressione Ctrl+C para encerrar.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

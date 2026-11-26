import sqlite3
from pathlib import Path

import click
from flask import Flask, current_app, g

def get_db() -> sqlite3.Connection:
    if "db" not in g:
        path = current_app.config["DATABASE"]
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        g.db = conn
    return g.db

def close_db(_exc=None) -> None:
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()

def _migrate(conn: sqlite3.Connection) -> None:
    columns = {row["name"] for row in conn.execute("PRAGMA table_info(delivery_orders)")}
    if "app_order_id" not in columns:
        conn.execute("ALTER TABLE delivery_orders ADD COLUMN app_order_id TEXT NOT NULL DEFAULT ''")
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_orders_app_order ON delivery_orders (app_order_id)"
    )
    conn.commit()

def init_db() -> None:
    conn = get_db()
    with current_app.open_resource("schema.sql") as f:
        conn.executescript(f.read().decode("utf-8"))
    _migrate(conn)

@click.command("init-db")
def init_db_command() -> None:
    init_db()
    click.echo(f"Initialised database at {current_app.config['DATABASE']}")

def init_app(app: Flask) -> None:
    app.teardown_appcontext(close_db)
    app.cli.add_command(init_db_command)
    with app.app_context():
        init_db()

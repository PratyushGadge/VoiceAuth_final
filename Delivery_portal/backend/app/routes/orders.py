from flask import Blueprint, jsonify

from ..db import get_db

bp = Blueprint("orders", __name__, url_prefix="/api")

@bp.get("/orders")
def all_orders():
    rows = get_db().execute(
        "SELECT order_id, app_order_id, delivery_person_id, app, hostel, student_name, entered_at "
        "FROM delivery_orders ORDER BY order_id"
    ).fetchall()
    orders = [dict(row) for row in rows]
    return jsonify(count=len(orders), orders=orders)

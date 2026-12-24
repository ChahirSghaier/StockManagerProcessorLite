#!/usr/bin/env python3
"""Apply deterministic historical timestamps to the isolated DemoMarket dataset.

All catalog, stock, purchasing, invoice and payment records must already have
been created by the real SMP Lite HTTP API. This file only updates whitelisted
timestamp columns; it never inserts/deletes business rows or changes amounts,
quantities, statuses, prices, tax, or relationships.
"""

from __future__ import annotations

import argparse
import re
import sqlite3
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from datetime import timezone


COMPANY = "DemoMarket Tunisia"
ADMIN = "demomarket.admin"
AGENT = "demomarket.agent"
START = date(2026, 11, 21)
END = date(2026, 12, 20)
INVOICE_PATTERN = re.compile(r"^DMT-(2026\d{4})-(\d{2})$")


def timestamp(day: date, hour: int, minute: int = 0) -> int:
    # SQLite JDBC persists LocalDateTime as epoch milliseconds in this project.
    # Use the host's local timezone, matching the backend's LocalDateTime mapping.
    return int(datetime(day.year, day.month, day.day, hour, minute).timestamp() * 1000)


def instant_text(day: date, hour: int, minute: int = 0) -> str:
    """Serialize SQLite TIMESTAMP columns accepted by the JDBC driver and converter."""
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=timezone.utc).strftime("%Y-%m-%d %H:%M:%S.000")


def has_table(db: sqlite3.Connection, name: str) -> bool:
    return db.execute(
        "select 1 from sqlite_master where type='table' and name=?", (name,)
    ).fetchone() is not None


def columns(db: sqlite3.Connection, table: str) -> set[str]:
    return {row[1] for row in db.execute(f'pragma table_info("{table}")')}


def require_columns(db: sqlite3.Connection, table: str, required: set[str]) -> None:
    if not has_table(db, table):
        raise RuntimeError(f"required table is absent: {table}")
    missing = required - columns(db, table)
    if missing:
        raise RuntimeError(f"required columns are absent from {table}: {sorted(missing)}")


def validate_dataset(db: sqlite3.Connection) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    version = db.execute("select coalesce(max(version), 0) from database_version").fetchone()[0]
    if version != 39:
        raise RuntimeError(f"expected schema V39, found V{version}")
    company = db.execute("select company_name from company_settings order by rowid limit 1").fetchone()
    if company is None or company[0] != COMPANY:
        raise RuntimeError("database does not belong to DemoMarket Tunisia")
    customers = db.execute("select count(*) from customers").fetchone()[0]
    if customers != 0:
        raise RuntimeError(f"expected zero customers, found {customers}")
    users = {row[0] for row in db.execute("select username from users")}
    if not {ADMIN, AGENT}.issubset(users):
        raise RuntimeError("both expected DemoMarket accounts must already exist")

    categories = db.execute("select count(*) from categories where name in ("
        "'Épicerie','Boissons','Produits laitiers','Conserves','Hygiène','Entretien',"
        "'Boulangerie','Papeterie','Accessoires','Maison')").fetchone()[0]
    products = db.execute("select count(*) from products where sku like 'DMT-%'").fetchone()[0]
    suppliers = db.execute("select count(*) from procurement_suppliers where code like 'DMT-SUP-%'").fetchone()[0]
    storage_areas = db.execute("select count(*) from stock_locations where kind='STORAGE_AREA' and active=1 and parent_id=("
        "select id from stock_locations where code='MAGASIN' limit 1)").fetchone()[0]
    if (categories, products, suppliers, storage_areas) != (10, 60, 8, 4):
        raise RuntimeError(
            "dataset counts mismatch: "
            f"categories={categories}, products={products}, suppliers={suppliers}, storageAreas={storage_areas}"
        )

    purchase_orders = db.execute("select id, created_at from purchase_orders order by created_at, id").fetchall()
    if len(purchase_orders) != 12:
        raise RuntimeError(f"expected 12 purchase orders, found {len(purchase_orders)}")
    incomplete = db.execute(
        "select count(*) from purchase_order_lines where abs(ordered_quantity-received_quantity)>0.000001"
    ).fetchone()[0]
    if incomplete:
        raise RuntimeError(f"{incomplete} purchase order line(s) are not fully received")

    invoices = db.execute(
        "select id, numero_facture, date_emission, montant_ttc_exact, montant_paye_exact, "
        "customer_long_id, acheteur_id, statut "
        "from invoices where numero_facture like 'DMT-%' order by numero_facture"
    ).fetchall()
    if len(invoices) != 120:
        raise RuntimeError(f"expected 120 DemoMarket invoices, found {len(invoices)}")
    invoice_ids: set[str] = set()
    for invoice_id, number, emission, total, paid, customer_id, buyer_id, status in invoices:
        match = INVOICE_PATTERN.fullmatch(number or "")
        if not match:
            raise RuntimeError(f"unexpected DemoMarket invoice number: {number}")
        expected_day = datetime.strptime(match.group(1), "%Y%m%d").date()
        sale_index = int(match.group(2))
        emitted_day = date.fromtimestamp(emission / 1000) if emission is not None else None
        if not (START <= expected_day <= END) or emitted_day != expected_day:
            raise RuntimeError(f"invoice date mismatch for {number}: stored={emission}")
        if customer_id is not None or buyer_id is not None:
            raise RuntimeError(f"invoice {number} unexpectedly references a customer")
        if status != "PAYEE" or total is None or paid is None:
            raise RuntimeError(f"invoice {number} is not fully paid with exact Money values")
        payment_rows = db.execute(
            "select montant_exact from invoice_payments where invoice_id=?", (invoice_id,)
        ).fetchall()
        if len(payment_rows) != 1 or payment_rows[0][0] is None:
            raise RuntimeError(f"invoice {number} must have exactly one exact payment")
        payment_total = Decimal(payment_rows[0][0])
        if Decimal(total) != Decimal(paid) or Decimal(total) != payment_total:
            raise RuntimeError(f"invoice/payment totals do not reconcile for {number}")
        if sale_index < 1 or sale_index > 4:
            raise RuntimeError(f"unexpected sale sequence for {number}")
        invoice_ids.add(invoice_id)

    line_rows = db.execute(
        "select il.invoice_id, il.product_id, il.prix_unitaire_exact, il.quantite, "
        "il.tax_included_in_price, il.prix_ttc_saisi, il.total_ttc_exact, il.remise_valeur, "
        "p.prix_vente_minor, p.prix_vente_scale, p.prix_vente_currency, p.prix_vente_basis "
        "from invoice_lines il join invoices i on i.id=il.invoice_id "
        "join products p on p.id=il.product_id where i.numero_facture like 'DMT-%'"
    ).fetchall()
    if len(line_rows) != 240:
        raise RuntimeError(f"expected 240 DemoMarket invoice lines, found {len(line_rows)}")
    line_totals: dict[str, Decimal] = {invoice_id: Decimal("0") for invoice_id in invoice_ids}
    line_counts: dict[str, int] = {invoice_id: 0 for invoice_id in invoice_ids}
    for invoice_id, _product_id, unit_price, quantity, tax_included, price_ttc, total_ttc, discount, minor, scale, currency, basis in line_rows:
        if tax_included != 1 or price_ttc != 1 or currency != "TND" or basis != "TTC":
            raise RuntimeError(f"sale line for invoice {invoice_id} does not preserve the catalogue TTC basis")
        if unit_price is None or total_ttc is None or minor is None or scale is None:
            raise RuntimeError(f"sale line for invoice {invoice_id} lacks exact Money values")
        if Decimal(unit_price) != Decimal(minor).scaleb(-int(scale)):
            raise RuntimeError(f"sale line for invoice {invoice_id} differs from its product TTC price")
        if Decimal(str(discount or "0")) != Decimal("0"):
            raise RuntimeError(f"unexpected discount in DemoMarket invoice {invoice_id}")
        expected_line_total = Decimal(unit_price) * Decimal(str(quantity))
        if Decimal(total_ttc) != expected_line_total:
            raise RuntimeError(f"TTC line total does not reconcile for invoice {invoice_id}")
        line_totals[invoice_id] += Decimal(total_ttc)
        line_counts[invoice_id] += 1
    for invoice_id, number, _emission, total, _paid, _customer_id, _buyer_id, _status in invoices:
        if line_counts[invoice_id] != 2 or line_totals[invoice_id] != Decimal(total):
            raise RuntimeError(f"invoice total does not reconcile to its two TTC lines: {number}")

    movement_counts = dict(db.execute(
        "select sm.type, count(*) from stock_movements sm join products p on p.id=sm.product_id "
        "where p.sku like 'DMT-%' group by sm.type"
    ).fetchall())
    if movement_counts != {"EXIT": 240, "IN": 60, "INITIALIZATION": 60}:
        raise RuntimeError(f"unexpected DemoMarket stock movement counts: {movement_counts}")
    for invoice_id in invoice_ids:
        movement_count = db.execute(
            "select count(*) from stock_movements where type='EXIT' and "
            "(reference_id=? or origin_id=? or reference_number=?)", (invoice_id, invoice_id, invoice_id)
        ).fetchone()[0]
        if movement_count != 2:
            raise RuntimeError(f"invoice {invoice_id} is not backed by two stock-exit movements")
    for order_id, _created_at in purchase_orders:
        movement_count = db.execute(
            "select count(*) from stock_movements where type='IN' and origin='PURCHASE_RECEIPT' and reference_id=?",
            (order_id,),
        ).fetchone()[0]
        line_count = db.execute(
            "select count(*) from purchase_order_lines where purchase_order_id=?", (order_id,)
        ).fetchone()[0]
        if movement_count != line_count:
            raise RuntimeError(f"purchase order {order_id} does not match its receipt movements")

    balances = db.execute(
        "select sb.product_id, sb.location_id, sb.current_quantity, "
        "coalesce(sum(case when sm.type in ('INITIALIZATION','IN') and sm.to_location_id=sb.location_id "
        "then sm.quantite else 0 end),0)-coalesce(sum(case when sm.type='EXIT' and sm.from_location_id=sb.location_id "
        "then sm.quantite else 0 end),0) as recalculated "
        "from stock_balances sb join products p on p.id=sb.product_id "
        "left join stock_movements sm on sm.product_id=sb.product_id "
        "where p.sku like 'DMT-%' group by sb.product_id,sb.location_id,sb.current_quantity"
    ).fetchall()
    if len(balances) != 60 or any(abs(float(actual) - float(calculated)) > 0.000001 for _pid, _loc, actual, calculated in balances):
        raise RuntimeError("DemoMarket stock balances do not reconcile to initialization, receipts and sales")

    return purchase_orders, [(row[0], row[1]) for row in invoices]


def retime(db: sqlite3.Connection, purchase_orders: list[tuple[str, str]], invoices: list[tuple[str, str]]) -> dict[str, int]:
    require_columns(db, "purchase_orders", {"id", "created_at", "approved_at", "closed_at"})
    require_columns(db, "purchase_order_lines", {"purchase_order_id", "ordered_quantity", "received_quantity"})
    require_columns(db, "invoices", {"id", "numero_facture", "date_creation", "date_modification", "date_emission", "date_paiement"})
    require_columns(db, "invoice_payments", {"invoice_id", "date_paiement"})
    require_columns(db, "stock_movements", {"product_id", "type", "origin", "origin_type", "origin_id", "reference_id", "reference_number", "timestamp"})
    require_columns(db, "stock_balances", {"product_id", "location_id", "created_at", "updated_at", "last_movement_timestamp"})
    require_columns(db, "products", {"id", "sku", "date_creation", "date_modification"})

    counts = {"purchaseOrders": 0, "invoices": 0, "payments": 0, "stockMovements": 0,
              "openingStockMovements": 0, "catalogRows": 0}
    invoice_days: dict[str, date] = {}
    for invoice_id, number in invoices:
        match = INVOICE_PATTERN.fullmatch(number)
        if match is None:
            raise RuntimeError(f"unexpected invoice number: {number}")
        day = datetime.strptime(match.group(1), "%Y%m%d").date()
        sale_sequence = int(match.group(2))
        event_minute = 10 + (sale_sequence - 1) * 12
        created = timestamp(day, 9, event_minute)
        paid = timestamp(day, 17, event_minute)
        invoice_days[invoice_id] = day
        db.execute(
            "update invoices set date_creation=?, date_modification=?, date_paiement=? where id=?",
            (created, paid, paid, invoice_id),
        )
        db.execute("update invoice_payments set date_paiement=? where invoice_id=?", (paid, invoice_id))
        if has_table(db, "payment_ledger"):
            db.execute("update payment_ledger set created_at=? where invoice_id=?", (paid, invoice_id))
        if has_table(db, "payment_requests"):
            db.execute(
                "update payment_requests set created_at=?, processed_at=? where invoice_id=?",
                (paid, paid, invoice_id),
            )
        cursor = db.execute(
            "update stock_movements set timestamp=? where reference_id=? or origin_id=? or reference_number=?",
            (timestamp(day, 17, event_minute), invoice_id, invoice_id, number),
        )
        counts["stockMovements"] += cursor.rowcount
        counts["invoices"] += 1
        counts["payments"] += db.execute(
            "select count(*) from invoice_payments where invoice_id=?", (invoice_id,)
        ).fetchone()[0]

    for index, (order_id, _created_at) in enumerate(purchase_orders):
        day = START + timedelta(days=2 + index * 2)
        created = instant_text(day, 9, 0)
        approved = instant_text(day, 10, 0)
        received = instant_text(day, 11, 0)
        db.execute(
            "update purchase_orders set created_at=?, approved_at=?, closed_at=? where id=?",
            (created, approved, received, order_id),
        )
        cursor = db.execute(
            "update stock_movements set timestamp=? where type='IN' and origin='PURCHASE_RECEIPT' and reference_id=?",
            (received, order_id),
        )
        counts["stockMovements"] += cursor.rowcount
        counts["purchaseOrders"] += 1

    opening = timestamp(START, 8, 0)
    counts["catalogRows"] += db.execute(
        "update products set date_creation=?, date_modification=? where sku like 'DMT-%'",
        (opening, opening),
    ).rowcount
    if has_table(db, "categories"):
        counts["catalogRows"] += db.execute(
            "update categories set created_at=?, updated_at=? where name in ("
            "'Épicerie','Boissons','Produits laitiers','Conserves','Hygiène','Entretien',"
            "'Boulangerie','Papeterie','Accessoires','Maison')",
            (opening, opening),
        ).rowcount
    if has_table(db, "stock_locations"):
        counts["catalogRows"] += db.execute(
            "update stock_locations set created_at=?, updated_at=? where code='MAGASIN' or parent_id=("
            "select id from stock_locations where code='MAGASIN' limit 1)",
            (opening, opening),
        ).rowcount

    # Opening inventory uses the API's INITIALIZATION movement; purchase
    # receipts and sales have already been matched to their source records.
    cursor = db.execute(
        "update stock_movements set timestamp=? where product_id in (select id from products where sku like 'DMT-%') "
        "and type='INITIALIZATION'",
        (opening,),
    )
    counts["openingStockMovements"] = cursor.rowcount

    db.execute(
        "update stock_balances set created_at=?, updated_at=coalesce((select max(sm.timestamp) from stock_movements sm "
        "where sm.product_id=stock_balances.product_id and (sm.from_location_id=stock_balances.location_id "
        "or sm.to_location_id=stock_balances.location_id)), ?), last_movement_timestamp=coalesce((select max(sm.timestamp) "
        "from stock_movements sm where sm.product_id=stock_balances.product_id and "
        "(sm.from_location_id=stock_balances.location_id or sm.to_location_id=stock_balances.location_id)), ?) "
        "where product_id in (select id from products where sku like 'DMT-%')",
        (opening, opening, opening),
    )
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", required=True, type=Path)
    parser.add_argument("--execute", action="store_true", help="apply timestamp-only updates")
    parser.add_argument("--confirm-demo", default="")
    args = parser.parse_args()

    path = args.database.expanduser().resolve(strict=True)
    if path.name.lower() != "smplite.db" or not any(part.lower().startswith("demomarket-") for part in path.parts):
        raise SystemExit("refusing: database must be smplite.db inside a dedicated demomarket-* directory")
    if path.is_symlink():
        raise SystemExit("refusing: symlinked database paths are not accepted")
    if args.execute and args.confirm_demo != COMPANY:
        raise SystemExit('refusing: write mode requires --confirm-demo="DemoMarket Tunisia"')

    db = sqlite3.connect(path)
    try:
        db.execute("pragma foreign_keys=on")
        integrity = db.execute("pragma integrity_check").fetchone()[0]
        if integrity != "ok":
            raise RuntimeError(f"SQLite integrity check failed: {integrity}")
        purchase_orders, invoices = validate_dataset(db)
        print(f"Target: {path}")
        print("SQLite integrity: ok; schema: V39; customers: 0")
        print(f"Verified source rows: purchaseOrders={len(purchase_orders)}, paidInvoices={len(invoices)}")
        if not args.execute:
            print("Mode: DRY RUN; no timestamps changed.")
            return 0
        with db:
            changed = retime(db, purchase_orders, invoices)
        print("Mode: EXECUTE; only whitelisted historical timestamp fields were updated.")
        print(changed)
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())

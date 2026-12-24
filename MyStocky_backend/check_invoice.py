import sqlite3

conn = sqlite3.connect('smplite.db')
c = conn.cursor()

# 1. Check invoice lines for the specific invoice
print("=== INVOICE LINES FOR FB8DD514 ===\n")
try:
    c.execute("""
        SELECT id, invoice_id, localisation, quantite, unite, produit_id, nom_produit
        FROM invoice_lines
        WHERE invoice_id = 'FB8DD514-0C1A-45DD-BDBC-27C0049DBD42'
    """)
    rows = c.fetchall()
    if rows:
        for r in rows:
            print(f"  line_id={r[0]} | inv={r[1]} | loc={r[2]} | qty={r[3]} | unit={r[4]} | product={r[5]} | name={r[6]}")
    else:
        print("  NO LINES FOUND for this invoice_id")
except Exception as e:
    print(f"  Error: {e}")

# 2. Check all invoices to find the right one
print("\n=== RECENT INVOICES ===\n")
try:
    c.execute("""
        SELECT id, numero_facture, statut, type, localisation
        FROM invoices
        ORDER BY date_emission DESC
        LIMIT 10
    """)
    for r in c.fetchall():
        print(f"  id={r[0]} | num={r[1]} | status={r[2]} | type={r[3]} | loc={r[4]}")
except Exception as e:
    print(f"  Error: {e}")

# 3. Check stock_locations
print("\n=== STOCK LOCATIONS ===\n")
try:
    c.execute("""
        SELECT id, code, kind, active, parent_id
        FROM stock_locations
        ORDER BY kind, code
    """)
    for r in c.fetchall():
        print(f"  id={r[0]} | code={r[1]} | kind={r[2]} | active={r[3]} | parent={r[4]}")
except Exception as e:
    print(f"  Error: {e}")

# 4. Check table names
print("\n=== ALL TABLES ===\n")
try:
    c.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
    for r in c.fetchall():
        print(f"  {r[0]}")
except Exception as e:
    print(f"  Error: {e}")

conn.close()

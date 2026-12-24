import sqlite3

conn = sqlite3.connect('smplite.db')
c = conn.cursor()

# Check invoice lines
print("=== INVOICE LINES FOR FB8DD514 ===\n")
c.execute("""
    SELECT id, invoice_id, localisation, quantite, unite, product_id, nom_produit, unite_base
    FROM invoice_lines
    WHERE invoice_id = 'FB8DD514-0C1A-45DD-BDBC-27C0049DBD42'
""")
rows = c.fetchall()
if rows:
    for r in rows:
        print(f"  line_id={r[0]}")
        print(f"    localisation={r[2]}")
        print(f"    quantite={r[3]} | unite={r[4]} | unite_base={r[7]}")
        print(f"    product_id={r[5]} | nom={r[6]}")
        print()
else:
    print("  NO LINES FOUND")

# Check invoice details
print("=== INVOICE DETAILS ===\n")
c.execute("""
    SELECT id, numero_facture, statut, type, nature
    FROM invoices
    WHERE id = 'FB8DD514-0C1A-45DD-BDBC-27C0049DBD42'
""")
r = c.fetchone()
if r:
    print(f"  id={r[0]}")
    print(f"  numero={r[1]}")
    print(f"  statut={r[2]}")
    print(f"  type={r[3]}")
    print(f"  nature={r[4]}")

# Check SalesStockLocationResolver logic
print("\n=== SALES STOCK LOCATION RESOLVER ===\n")
c.execute("""
    SELECT sl.id, sl.code, sl.kind, sl.active, sl.parent_id
    FROM stock_locations sl
    WHERE sl.active = 1
    ORDER BY sl.kind, sl.code
""")
for r in c.fetchall():
    print(f"  code={r[1]} | kind={r[2]} | active={r[3]} | parent={r[4]}")

conn.close()

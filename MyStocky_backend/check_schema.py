import sqlite3

conn = sqlite3.connect('smplite.db')
c = conn.cursor()

# Check invoice_lines columns
print("=== INVOICE_LINES COLUMNS ===\n")
c.execute("PRAGMA table_info(invoice_lines)")
for r in c.fetchall():
    print(f"  {r[1]} ({r[2]})")

# Check invoices columns
print("\n=== INVOICES COLUMNS ===\n")
c.execute("PRAGMA table_info(invoices)")
for r in c.fetchall():
    print(f"  {r[1]} ({r[2]})")

# Find the invoice
print("\n=== SEARCHING FOR INVOICE FB8DD... ===\n")
c.execute("SELECT id, numero_facture, statut, type FROM invoices WHERE id LIKE 'FB8DD%' OR numero_facture LIKE 'FB8DD%'")
rows = c.fetchall()
if rows:
    for r in rows:
        print(f"  Found: id={r[0]} | num={r[1]} | status={r[2]} | type={r[3]}")
else:
    print("  Not found. Listing all invoices:")
    c.execute("SELECT id, numero_facture, statut, type FROM invoices ORDER BY date_emission DESC LIMIT 15")
    for r in c.fetchall():
        print(f"  id={r[0]} | num={r[1]} | status={r[2]} | type={r[3]}")

conn.close()

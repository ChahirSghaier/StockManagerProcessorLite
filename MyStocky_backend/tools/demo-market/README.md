# DemoMarket Tunisia seed

This tool builds a synthetic DemoMarket Tunisia database through the existing
SMP Lite HTTP API. It does not write SQLite business records directly. It uses
setup, category, product, supplier, purchase-order, receiving, invoice, and
payment endpoints, so domain validation and stock effects run in the backend.

## Safety and repeatability

- Run against a fresh, dedicated V39 copy in a temporary working directory.
- Bind the backend to `127.0.0.1` and use a port other than the active desktop
  application’s port.
- The default mode is read-only `--dry-run`.
- A write run requires `--execute` and the exact confirmation
  `--confirm-demo="DemoMarket Tunisia"`.
- The generator refuses a non-DemoMarket company and refuses any database with
  customers. It creates no customer records.
- Categories and products are matched by names and SKU, suppliers by code,
  invoices by deterministic invoice number, and purchase orders by supplier,
  location, and line signature. Re-running against the same complete database
  does not create duplicates.
- If an operation fails partway through, the tool leaves completed domain
  operations in place and can resume by those natural keys. It never clears or
  resets a database.
- Passwords are provided only through process environment variables and are
  not printed or written by this tool.

## Dataset

The target period is 21 November through 20 December 2026. The plan includes
10 categories, 60 products in TND, 8 synthetic suppliers, four `STORAGE_AREA`
children below `MAGASIN`, 12 purchase orders, initial stock, receipts, 120 paid
sales invoices (four per day), and no clients. Products and their purchase and
sale lines are distributed across the four storage areas. Each invoice has two
product lines and no buyer/customer association. Product stock and all later
purchase/sale effects are applied by the real API.

## Historical dates

The purchase-order API assigns creation, approval and receipt timestamps from
the backend clock. After the API seed finishes, run
`normalize-demo-history.py` on the dedicated DEMO database. Its default is a
read-only dry run. The guarded write mode updates only timestamp columns for
DemoMarket catalog rows, purchase orders, invoice/payment records, stock
movements and stock balances. It does not insert or delete records and does
not change prices, taxes, quantities, payment amounts, statuses or relations.
The business operations themselves must already exist from the API seed.

## Run

Start the backend from a disposable database directory containing a copy of
the packaged `smplite.db`, using a loopback-only alternate port, for example:

```powershell
java -Dserver.address=127.0.0.1 -Dserver.port=8181 -jar <candidate-backend.jar>
```

In another shell, first preview the plan:

```powershell
node .\tools\demo-market\seed-demomarket.mjs --base-url=http://127.0.0.1:8181 --dry-run
```

After the seed completes, preview and then apply the historical timestamps:

```powershell
py -3 .\tools\demo-market\normalize-demo-history.py --database <dedicated-demomarket-directory>\smplite.db
py -3 .\tools\demo-market\normalize-demo-history.py --database <dedicated-demomarket-directory>\smplite.db --execute --confirm-demo="DemoMarket Tunisia"
```

For a write run, set fresh temporary passwords in the current process only:

```powershell
$env:SMP_DEMO_ADMIN_PASSWORD = '<temporary password, 12+ characters>'
$env:SMP_DEMO_AGENT_PASSWORD = '<different temporary password, 12+ characters>'
node .\tools\demo-market\seed-demomarket.mjs --base-url=http://127.0.0.1:8181 --execute --confirm-demo="DemoMarket Tunisia"
```

The seed uses the official initial setup workflow. On the first run it creates
`demomarket.admin`, then creates `demomarket.agent` through the ADMIN user
endpoint. The caller must preserve the two passwords separately; the tool does
not persist them in source or its output. Do not run the command against a
customer, existing DEMO, or ordinary application profile.

Both tools must be run only against a disposable, named `demomarket-*`
directory. Keep their logs and the post-seed integrity/count report with the
candidate manifest. The historical helper refuses databases that do not match
the expected V39 company, account, category, product, supplier, location,
purchase-order, no-customer and invoice counts.

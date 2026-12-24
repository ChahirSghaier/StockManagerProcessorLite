# SMP Lite — User Guide

## Overview

SMP Lite is a desktop inventory management application built on Electron and Angular. It connects to a local Spring Boot backend for stock management, warehouse operations, transfers, and inventory counts.

## Getting Started

1. **Launch the app** — double-click the SMP Lite desktop icon.
2. **Login** — enter your credentials (admin or agent).
3. **Dashboard** — the landing page shows key stock metrics.
4. **Navigation** — use the sidebar to access all features.

## Main Features

### Stock Dashboard
- View stock levels across warehouses and locations.
- Cards show total products, active locations, pending transfers, and pending counts.
- The sync status badge (top-right) indicates offline queue state.

### Products
- Browse, search, and filter products.
- Click a product to view details (SKU, barcode, stock balance, price).
- Admin: create, edit, and delete products.

### Warehouses
- Manage warehouses (create, edit, delete).
- Each warehouse has a name, code, and description.

### Locations
- View and manage storage locations (Warehouse, Zone, Shelf, Bin).
- Admin: full CRUD. Agent: read-only.

### Stock Transfers
- Move stock between locations.
- Create transfers, add line items, submit for processing.
- Tracks status: Pending → Completed / Cancelled.

### Inventory Counts
- Conduct stock counts / adjustments.
- Submit adjustments with reason codes.
- View count history.

### Admin Pages
- **Queue** — monitor offline sync queue (pending, retrying, poisoned, archived entries).
- **Health** — backend and system health status.
- **Diagnostic** — system info for support (versions, memory, queue stats, database files).
- **Backup & Restore** — create and restore SQLite database backups.
- **Offline Sync Settings** — configure replay interval, max retries, archive retention.

## Tips

- The app works offline — queued requests sync automatically when connectivity is restored.
- Use the **Refresh** button on each page to reload data.
- For issues, check the **Diagnostic** page to gather system information.
- Create regular backups via **Admin > Backup & Restore**.

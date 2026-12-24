-- ============================================================================
-- SMP Lite — SQLite Schema (v1.1)
-- Optimisé pour : single-user desktop, perf, évolutivité
-- Compatible API : 100% transparent pour Angular/Ionic
-- ============================================================================

PRAGMA journal_mode = WAL;          -- Write-Ahead Logging : lectures non-bloquantes
PRAGMA foreign_keys = ON;            -- Intégrité référentielle
PRAGMA synchronous = NORMAL;         -- Perf vs sécurité balanced
PRAGMA cache_size = -64000;          -- 64 MB cache
PRAGMA temp_store = MEMORY;          -- Temp tables en RAM
PRAGMA mmap_size = 268435456;        -- 256 MB memory-map

-- ════════════════════════════════════════════════════════════════════════════
-- DOMAIN 1 : CONFIG & SYSTEM
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE company_settings (
    id          TEXT PRIMARY KEY,
    company_name TEXT NOT NULL,
    store_name  TEXT,
    address     TEXT,
    phone       TEXT,
    vat_rate    REAL NOT NULL DEFAULT 0.19,
    currency    TEXT NOT NULL DEFAULT 'TND',
    currency_decimals INTEGER NOT NULL DEFAULT 3,
    country     TEXT,
    language    TEXT DEFAULT 'fr',
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE license_info (
    id                      TEXT PRIMARY KEY,
    company_id              TEXT REFERENCES company_settings(id),
    machine_id              TEXT,
    activated               INTEGER NOT NULL DEFAULT 0,
    activation_date         TEXT,
    activation_code         TEXT,
    license_version         INTEGER DEFAULT 1,
    license_id              TEXT,
    product                 TEXT DEFAULT 'SMP Lite',
    edition                 TEXT DEFAULT 'STANDARD',
    country                 TEXT,
    company_name            TEXT,
    license_type            TEXT DEFAULT 'TRIAL',
    generator_version       TEXT,
    issue_date              TEXT,
    installation_date       TEXT,
    trial_end_date          TEXT,
    state                   TEXT NOT NULL DEFAULT 'TRIAL_ACTIVE'
                            CHECK(state IN ('TRIAL_ACTIVE','TRIAL_EXPIRED','PENDING_PAYMENT','ACTIVE_LIFETIME','BLOCKED')),
    revoked                 INTEGER NOT NULL DEFAULT 0,
    pending_payment_end_date TEXT,
    payment_reference       TEXT,
    approved_date           TEXT,
    approved_by_user_id     TEXT,
    created_at              TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at              TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_license_machine ON license_info(machine_id);
CREATE INDEX idx_license_state ON license_info(state);

CREATE TABLE setup_state (
    id              TEXT PRIMARY KEY,
    step            TEXT NOT NULL DEFAULT 'PENDING'
                    CHECK(step IN ('PENDING','COMPANY','ADMIN','LOCATION','LICENSE','DONE')),
    company_id      TEXT REFERENCES company_settings(id),
    admin_user_id   TEXT,
    location_id     TEXT,
    completed_at    TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE ui_config (
    id              TEXT PRIMARY KEY DEFAULT 'default',
    dark_mode_enabled INTEGER NOT NULL DEFAULT 0,
    -- AgentModulesConfig → normalized columns
    module_stock_entry        INTEGER NOT NULL DEFAULT 1,
    module_product_input      INTEGER NOT NULL DEFAULT 1,
    module_products_list      INTEGER NOT NULL DEFAULT 1,
    module_invoice_upload     INTEGER NOT NULL DEFAULT 1,
    module_create_invoice     INTEGER NOT NULL DEFAULT 1,
    module_payment_approval   INTEGER NOT NULL DEFAULT 1,
    module_invoice_view       INTEGER NOT NULL DEFAULT 1,
    -- EnterpriseSignatureConfig → normalized columns
    signature_enabled         INTEGER NOT NULL DEFAULT 0,
    signature_signer_name     TEXT,
    signature_signer_role     TEXT,
    signature_stamp_base64    TEXT,
    signature_stamp_mime      TEXT,
    signature_stamp_width_px  INTEGER,
    signature_digital_enabled INTEGER NOT NULL DEFAULT 0,
    signature_digital_provider TEXT,
    signature_digital_cert_alias TEXT,
    -- Stock location codes (JSON array)
    stock_location_codes      TEXT DEFAULT '[]',
    updated_at              TEXT NOT NULL DEFAULT (datetime('now')),
    updated_by              TEXT
);

CREATE TABLE users (
    id              TEXT PRIMARY KEY,
    username        TEXT NOT NULL UNIQUE,
    email           TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    role            TEXT NOT NULL DEFAULT 'AGENT'
                    CHECK(role IN ('ADMIN','AGENT')),
    nom             TEXT,
    telephone       TEXT,
    device_token    TEXT,
    actif           INTEGER NOT NULL DEFAULT 1,
    account_status  TEXT DEFAULT 'ACTIVE'
                    CHECK(account_status IN ('ACTIVE','SUSPENDED','DISABLED')),
    gender          TEXT CHECK(gender IN ('MASCULIN','FEMININ')),
    preferred_language TEXT DEFAULT 'fr',
    permissions     TEXT DEFAULT '[]',       -- JSON array
    date_creation   TEXT NOT NULL DEFAULT (datetime('now')),
    date_last_login TEXT
);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_actif ON users(actif);


-- ════════════════════════════════════════════════════════════════════════════
-- DOMAIN 2 : PRODUCTS & CATEGORIES
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE categories (
    id              TEXT PRIMARY KEY,
    nom             TEXT NOT NULL,
    description     TEXT,
    date_creation   TEXT NOT NULL DEFAULT (datetime('now')),
    date_modification TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_categories_nom ON categories(nom);

CREATE TABLE products (
    id                  TEXT PRIMARY KEY,
    sku                 TEXT NOT NULL UNIQUE,
    nom                 TEXT NOT NULL,
    description         TEXT,
    categorie_id        TEXT REFERENCES categories(id),
    code_barres         TEXT,
    actif               INTEGER NOT NULL DEFAULT 1,
    statut              TEXT DEFAULT 'EN_STOCK'
                        CHECK(statut IN ('EN_STOCK','RUPTURE','EN_COMMANDE','DISCONTINUE')),
    -- Flexible attributes (truly schema-less data only)
    attributs           TEXT DEFAULT '{}',      -- JSON object
    -- Unit system metadata
    unit_system         TEXT DEFAULT 'SIMPLE',  -- 'SIMPLE', 'HIERARCHY'
    base_unit           TEXT DEFAULT 'piece',
    -- Audit
    cree_par_user_id    TEXT REFERENCES users(id),
    modifie_par_user_id TEXT REFERENCES users(id),
    date_creation       TEXT NOT NULL DEFAULT (datetime('now')),
    date_modification   TEXT NOT NULL DEFAULT (datetime('now')),
    version             INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_products_categorie ON products(categorie_id);
CREATE INDEX idx_products_actif ON products(actif);
CREATE INDEX idx_products_statut ON products(statut);
CREATE INDEX idx_products_nom ON products(nom);
CREATE INDEX idx_products_code_barres ON products(code_barres);

-- Map<String, StockInfo> normalized:
--   produit.stock["piece"] → product_units
--   StockInfo.quantitesParLocalisation → stock_balances
CREATE TABLE product_units (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    unit_name       TEXT NOT NULL,              -- 'piece', 'carton', etc.
    unit_type       TEXT NOT NULL DEFAULT 'STANDARD'
                    CHECK(unit_type IN ('BASE','STANDARD','FRACTION')),
    sort_order      INTEGER NOT NULL DEFAULT 0,
    min_quantity    REAL NOT NULL DEFAULT 0,
    max_quantity    REAL,
    notes           TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(product_id, unit_name)
);
CREATE INDEX idx_product_units_product ON product_units(product_id);

-- Unit conversion rules (from ProductUnitHierarchy.rules)
CREATE TABLE unit_conversion_rules (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    from_unit       TEXT NOT NULL,
    to_unit         TEXT NOT NULL,
    factor          REAL NOT NULL,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (product_id, from_unit) REFERENCES product_units(product_id, unit_name),
    FOREIGN KEY (product_id, to_unit) REFERENCES product_units(product_id, unit_name)
);
CREATE INDEX idx_conversion_rules_product ON unit_conversion_rules(product_id);

-- Sale prices per unit (from ProductUnitHierarchy.salePrices)
CREATE TABLE product_sale_prices (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    unit_name       TEXT NOT NULL,
    price           REAL NOT NULL,
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(product_id, unit_name),
    FOREIGN KEY (product_id, unit_name) REFERENCES product_units(product_id, unit_name)
);

-- Purchase prices per unit (from ProductUnitHierarchy.purchasePrices)
-- Kept for margin calculation, NOT for purchasing
CREATE TABLE product_purchase_prices (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    unit_name       TEXT NOT NULL,
    price           REAL NOT NULL,
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(product_id, unit_name),
    FOREIGN KEY (product_id, unit_name) REFERENCES product_units(product_id, unit_name)
);

-- Product main pricing (from PricingInfo embedded doc)
CREATE TABLE product_pricing (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id          TEXT NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
    prix_achat          REAL,
    prix_achat_ht       REAL,
    prix_vente          REAL,
    prix_vente_taxe     REAL,
    marge               REAL,
    marge_percentage    REAL,
    tva_incluse_prix_achat INTEGER NOT NULL DEFAULT 0,
    tva_applicable      INTEGER NOT NULL DEFAULT 1,
    taux_tva            REAL NOT NULL DEFAULT 0.19,
    devise              TEXT DEFAULT 'TND',
    date_last_update    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- product_attributs (for Map<String, Object> — truly dynamic data)
CREATE TABLE product_attributes (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    attr_key        TEXT NOT NULL,
    attr_type       TEXT NOT NULL DEFAULT 'text'
                    CHECK(attr_type IN ('text','number','boolean','json')),
    text_value      TEXT,
    number_value    REAL,
    boolean_value   INTEGER,
    json_value      TEXT,      -- for complex nested data
    UNIQUE(product_id, attr_key)
);
CREATE INDEX idx_product_attributes_product ON product_attributes(product_id);

CREATE TABLE product_images (
    id                  TEXT PRIMARY KEY,
    product_id          TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    file_name           TEXT NOT NULL,
    content_type        TEXT NOT NULL,
    size_bytes          INTEGER NOT NULL,
    data                BLOB,               -- stored as files on disk, BLOB fallback
    uploaded_at         TEXT NOT NULL DEFAULT (datetime('now')),
    uploaded_by_user_id TEXT REFERENCES users(id)
);
CREATE INDEX idx_product_images_product ON product_images(product_id);


-- ════════════════════════════════════════════════════════════════════════════
-- DOMAIN 3 : STOCK LOCATIONS & BALANCES
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE stock_locations (
    id              TEXT PRIMARY KEY,
    code            TEXT NOT NULL UNIQUE,
    label           TEXT NOT NULL,
    type            TEXT NOT NULL DEFAULT 'STORE'
                    CHECK(type IN ('STORE','WAREHOUSE','HOME')),
    active          INTEGER NOT NULL DEFAULT 1,
    company_id      TEXT REFERENCES company_settings(id),
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_locations_active ON stock_locations(active);
CREATE INDEX idx_locations_type ON stock_locations(type);

-- Source of truth for stock quantities (per product × location × unit)
-- Replaces: Produit.stock[unit].quantitesParLocalisation
-- Replaces: StockBalance (MongoDB collection) — same structure
CREATE TABLE stock_balances (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id              TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    location_code           TEXT NOT NULL REFERENCES stock_locations(code),
    unit_name               TEXT NOT NULL,
    current_quantity        REAL NOT NULL DEFAULT 0,
    last_movement_timestamp TEXT,
    created_at              TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at              TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(product_id, location_code, unit_name),
    FOREIGN KEY (product_id, unit_name) REFERENCES product_units(product_id, unit_name)
);
CREATE INDEX idx_balances_product ON stock_balances(product_id);
CREATE INDEX idx_balances_location ON stock_balances(location_code);
CREATE INDEX idx_balances_product_location ON stock_balances(product_id, location_code);


-- ════════════════════════════════════════════════════════════════════════════
-- DOMAIN 4 : STOCK MOVEMENTS
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE stock_movements (
    id                      TEXT PRIMARY KEY,
    product_id              TEXT NOT NULL REFERENCES products(id),
    sku                     TEXT,
    unite                   TEXT NOT NULL,
    localisation_source     TEXT REFERENCES stock_locations(code),
    localisation_destination TEXT REFERENCES stock_locations(code),
    quantite                REAL NOT NULL CHECK(quantite > 0),
    -- Audit : preserve user-entered values before conversion
    unite_saisie            TEXT,
    quantite_saisie         REAL,
    quantite_convertie      REAL,
    type                    TEXT NOT NULL
                            CHECK(type IN ('IN','OUT','INITIALIZATION','TRANSFER','ADJUSTMENT')),
    origin                  TEXT,
    reference_id            TEXT,          -- invoice ID, etc.
    reference_number        TEXT,
    invoice_type            TEXT,
    invoice_nature          TEXT,
    tva_applicable          INTEGER,
    taux_tva                REAL,
    notes                   TEXT,
    idempotency_key         TEXT UNIQUE,
    timestamp               TEXT NOT NULL DEFAULT (datetime('now')),
    user_id                 TEXT REFERENCES users(id)
);
CREATE INDEX idx_movements_product ON stock_movements(product_id);
CREATE INDEX idx_movements_timestamp ON stock_movements(timestamp);
CREATE INDEX idx_movements_location_source ON stock_movements(localisation_source);
CREATE INDEX idx_movements_location_dest ON stock_movements(localisation_destination);
CREATE INDEX idx_movements_reference ON stock_movements(reference_id);
CREATE INDEX idx_movements_idempotency ON stock_movements(idempotency_key);
CREATE INDEX idx_movements_type ON stock_movements(type);
-- Performance : most common query pattern
CREATE INDEX idx_movements_product_timestamp ON stock_movements(product_id, timestamp DESC);


-- ════════════════════════════════════════════════════════════════════════════
-- DOMAIN 5 : INVOICES
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE invoice_sequences (
    id              TEXT PRIMARY KEY,
    last_value      INTEGER NOT NULL DEFAULT 0,
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE invoice_parties (
    id              TEXT PRIMARY KEY,
    nom             TEXT NOT NULL,
    adresse         TEXT,
    matricule_fiscal TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE invoices (
    id                      TEXT PRIMARY KEY,
    type                    TEXT NOT NULL DEFAULT 'VENTE'
                            CHECK(type IN ('VENTE','PAIEMENT')),
    nature                  TEXT NOT NULL DEFAULT 'AUTRE'
                            CHECK(nature IN ('STOCK','HORS_STOCK','MIXTE','AUTRE')),
    numero_facture          TEXT NOT NULL UNIQUE,
    vendeur_id              TEXT REFERENCES invoice_parties(id),
    acheteur_id             TEXT REFERENCES invoice_parties(id),
    date_emission           TEXT NOT NULL,
    agent_id                TEXT REFERENCES users(id),
    montant_ht              REAL NOT NULL DEFAULT 0,
    tva                     REAL NOT NULL DEFAULT 0,
    montant_ttc             REAL NOT NULL DEFAULT 0,
    tva_applicable          INTEGER NOT NULL DEFAULT 1,
    taux_tva                REAL NOT NULL DEFAULT 0.19,
    statut                  TEXT NOT NULL DEFAULT 'EN_ATTENTE'
                            CHECK(statut IN ('EN_ATTENTE','VALIDEE','PARTIELLEMENT_PAYEE','PAYEE','ANNULEE')),
    paid_by_user_id         TEXT REFERENCES users(id),
    mode_paiement           TEXT CHECK(mode_paiement IN ('ESPECES','CHEQUE','VIREMENT','CARTE_BANCAIRE','TICKET_RESTAURANT','TRAITE','MOBILE_MONEY','AUTRE')),
    montant_paye            REAL NOT NULL DEFAULT 0,
    date_paiement           TEXT,
    -- E-invoice signature (JSON, truly variable structure)
    e_invoice_signature     TEXT DEFAULT '{}',
    -- Scanned document metadata
    document_scanne         BLOB,
    document_nom            TEXT,
    document_type           TEXT,
    -- Cancellation
    annulee_par_user_id     TEXT REFERENCES users(id),
    date_annulation         TEXT,
    motif_annulation        TEXT,
    -- Audit
    date_creation           TEXT NOT NULL DEFAULT (datetime('now')),
    date_modification       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_invoices_numero ON invoices(numero_facture);
CREATE INDEX idx_invoices_statut ON invoices(statut);
CREATE INDEX idx_invoices_type ON invoices(type);
CREATE INDEX idx_invoices_nature ON invoices(nature);
CREATE INDEX idx_invoices_agent ON invoices(agent_id);
CREATE INDEX idx_invoices_date ON invoices(date_emission);
-- Performance : most common query patterns
CREATE INDEX idx_invoices_statut_type ON invoices(statut, type);
CREATE INDEX idx_invoices_date_statut ON invoices(date_emission, statut);

-- Facture.lignes → normalized
CREATE TABLE invoice_lines (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id          TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    line_index          INTEGER NOT NULL,
    product_id          TEXT REFERENCES products(id),
    service_code        TEXT REFERENCES service_definitions(code),
    nom_produit         TEXT,
    quantite            REAL NOT NULL,
    unite               TEXT NOT NULL,
    quantite_base       REAL,          -- converted to base unit
    unite_base          TEXT,          -- base unit name
    conversion_label    TEXT,
    localisation        TEXT,
    prix_unitaire       REAL NOT NULL,
    sous_total          REAL NOT NULL,
    hors_stock          INTEGER NOT NULL DEFAULT 0,
    tva_applicable      INTEGER NOT NULL DEFAULT 1,
    taux_tva            REAL NOT NULL DEFAULT 0.19,
    prix_ttc_saisi      INTEGER NOT NULL DEFAULT 0,
    -- NouveauProduitFacture (JSON — creation-on-the-fly product data)
    nouveau_produit     TEXT DEFAULT NULL,
    UNIQUE(invoice_id, line_index)
);
CREATE INDEX idx_invoice_lines_invoice ON invoice_lines(invoice_id);
CREATE INDEX idx_invoice_lines_product ON invoice_lines(product_id);

-- Facture.historiquePaiements → normalized
CREATE TABLE invoice_payments (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id          TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    user_id             TEXT REFERENCES users(id),
    mode_paiement       TEXT NOT NULL
                        CHECK(mode_paiement IN ('ESPECES','CHEQUE','VIREMENT','CARTE_BANCAIRE','TICKET_RESTAURANT','TRAITE','MOBILE_MONEY','AUTRE')),
    montant             REAL NOT NULL CHECK(montant > 0),
    date_paiement       TEXT NOT NULL DEFAULT (datetime('now')),
    date_echeance       TEXT,
    reference           TEXT,
    cumul_paye          REAL,
    reste_apres         REAL
);
CREATE INDEX idx_invoice_payments_invoice ON invoice_payments(invoice_id);

-- Facture.historiqueRetours → normalized
CREATE TABLE invoice_returns (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id          TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    product_id          TEXT REFERENCES products(id),
    service_code        TEXT,
    nom_produit         TEXT,
    unite               TEXT,
    quantite            REAL NOT NULL,
    localisation        TEXT,
    prix_unitaire       REAL,
    montant_ht_retour   REAL,
    montant_tva_retour  REAL,
    montant_ttc_retour  REAL,
    tva_applicable      INTEGER,
    taux_tva            REAL,
    prix_ttc_saisi      INTEGER DEFAULT 0,
    avoir_numero        TEXT,
    montant_avoir       REAL,
    motif               TEXT,
    user_id             TEXT REFERENCES users(id),
    date_retour         TEXT NOT NULL DEFAULT (datetime('now')),
    actif               INTEGER NOT NULL DEFAULT 1,
    annule_par_user_id  TEXT REFERENCES users(id),
    motif_annulation    TEXT,
    date_annulation     TEXT
);
CREATE INDEX idx_invoice_returns_invoice ON invoice_returns(invoice_id);


-- ════════════════════════════════════════════════════════════════════════════
-- DOMAIN 6 : SERVICES
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE service_definitions (
    id              TEXT PRIMARY KEY,
    code            TEXT NOT NULL UNIQUE,
    label           TEXT NOT NULL,
    default_unit_price REAL DEFAULT 0,
    unit            TEXT DEFAULT 'PRESTATION',
    taxable         INTEGER NOT NULL DEFAULT 0,
    active          INTEGER NOT NULL DEFAULT 1,
    billable        INTEGER NOT NULL DEFAULT 1,
    mandatory       INTEGER NOT NULL DEFAULT 0,
    sort_order      INTEGER DEFAULT 0,
    estimated_duration_minutes INTEGER,
    default_cost    REAL DEFAULT 0,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE service_executions (
    id                  TEXT PRIMARY KEY,
    invoice_id          TEXT NOT NULL REFERENCES invoices(id),
    service_code        TEXT NOT NULL REFERENCES service_definitions(code),
    service_label       TEXT,
    line_index          INTEGER NOT NULL,
    status              TEXT NOT NULL DEFAULT 'PLANNED'
                        CHECK(status IN ('PLANNED','IN_PROGRESS','DONE','CANCELLED')),
    assigned_to         TEXT,
    scheduled_date      TEXT,
    start_date          TEXT,
    completed_date      TEXT,
    cancelled_date      TEXT,
    cancellation_reason TEXT,
    notes               TEXT,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_service_exec_invoice ON service_executions(invoice_id);
CREATE INDEX idx_service_exec_status ON service_executions(status);


-- ════════════════════════════════════════════════════════════════════════════
-- DOMAIN 7 : POS / AGENT DAILY SESSIONS
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE agent_daily_sessions (
    id                      TEXT PRIMARY KEY,
    agent_id                TEXT NOT NULL REFERENCES users(id),
    agent_name              TEXT,
    session_date            TEXT NOT NULL,
    status                  TEXT NOT NULL DEFAULT 'OPEN'
                            CHECK(status IN ('OPEN','CLOSED')),
    presence_status         TEXT DEFAULT 'PRESENT'
                            CHECK(presence_status IN ('PRESENT','ABSENT','SUSPENDED','DISABLED')),
    auto_closed             INTEGER NOT NULL DEFAULT 0,
    prepared_at             TEXT,
    expected_open_at        TEXT,
    expected_close_at       TEXT,
    opened_at               TEXT,
    closed_at               TEXT,
    sales_invoice_count     INTEGER NOT NULL DEFAULT 0,
    payment_count           INTEGER NOT NULL DEFAULT 0,
    total_revenue           REAL NOT NULL DEFAULT 0,
    return_count            INTEGER NOT NULL DEFAULT 0,
    stock_transfer_count    INTEGER NOT NULL DEFAULT 0,
    total_sales_amount      REAL NOT NULL DEFAULT 0,
    total_return_amount     REAL NOT NULL DEFAULT 0,
    first_activity_at       TEXT,
    last_activity_at        TEXT,
    close_note              TEXT,
    linked_cash_session_id  TEXT,
    created_at              TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at              TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(agent_id, session_date)
);
CREATE INDEX idx_sessions_agent ON agent_daily_sessions(agent_id);
CREATE INDEX idx_sessions_date ON agent_daily_sessions(session_date);
CREATE INDEX idx_sessions_status ON agent_daily_sessions(status);

CREATE TABLE agent_daily_session_events (
    id              TEXT PRIMARY KEY,
    session_id      TEXT NOT NULL REFERENCES agent_daily_sessions(id) ON DELETE CASCADE,
    agent_id        TEXT NOT NULL REFERENCES users(id),
    event_type      TEXT NOT NULL,
    entity_type     TEXT,
    entity_id       TEXT,
    label           TEXT,
    details         TEXT,
    amount          REAL,
    timestamp       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_session_events_session ON agent_daily_session_events(session_id);
CREATE INDEX idx_session_events_agent ON agent_daily_session_events(agent_id);
CREATE INDEX idx_session_events_type ON agent_daily_session_events(event_type);
CREATE INDEX idx_session_events_timestamp ON agent_daily_session_events(timestamp DESC);


-- ════════════════════════════════════════════════════════════════════════════
-- DOMAIN 8 : AUDIT
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE audit_logs (
    id              TEXT PRIMARY KEY,
    action          TEXT NOT NULL
                    CHECK(action IN ('CREATE','UPDATE','DELETE','LOGIN','LOGOUT','EXPORT','OTHER')),
    entity_type     TEXT NOT NULL,
    entity_id       TEXT,
    user_id         TEXT REFERENCES users(id),
    details         TEXT,
    status          TEXT,
    timestamp       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_user ON audit_logs(user_id);
CREATE INDEX idx_audit_action ON audit_logs(action);


-- ════════════════════════════════════════════════════════════════════════════
-- VIEWS : Reporting & KPIs (API-compatible, no frontend changes)
-- ════════════════════════════════════════════════════════════════════════════

-- Ventes par jour (remplace l'agrégation MongoDB)
CREATE VIEW v_daily_sales AS
SELECT
    date(i.date_emission) AS sale_date,
    COUNT(DISTINCT i.id) AS invoice_count,
    SUM(i.montant_ttc) AS total_revenue,
    SUM(i.montant_ht) AS total_ht,
    SUM(i.tva) AS total_tax
FROM invoices i
WHERE i.statut != 'ANNULEE'
  AND i.type = 'VENTE'
GROUP BY date(i.date_emission);

-- Top produits (remplace l'agrégation MongoDB)
CREATE VIEW v_top_products AS
SELECT
    il.product_id,
    p.nom AS product_name,
    p.sku,
    SUM(il.quantite) AS total_quantity,
    SUM(il.sous_total) AS total_revenue
FROM invoice_lines il
JOIN invoices i ON i.id = il.invoice_id
JOIN products p ON p.id = il.product_id
WHERE i.statut != 'ANNULEE'
  AND i.type = 'VENTE'
  AND il.product_id IS NOT NULL
GROUP BY il.product_id
ORDER BY total_revenue DESC;

-- Top catégories
CREATE VIEW v_top_categories AS
SELECT
    p.categorie_id,
    c.nom AS category_name,
    SUM(il.quantite) AS total_quantity,
    SUM(il.sous_total) AS total_revenue
FROM invoice_lines il
JOIN invoices i ON i.id = il.invoice_id
JOIN products p ON p.id = il.product_id
LEFT JOIN categories c ON c.id = p.categorie_id
WHERE i.statut != 'ANNULEE'
  AND i.type = 'VENTE'
  AND il.product_id IS NOT NULL
GROUP BY p.categorie_id
ORDER BY total_revenue DESC;

-- Stock par produit (vue unifiée balances + units)
CREATE VIEW v_product_stock AS
SELECT
    p.id AS product_id,
    p.nom AS product_name,
    p.sku,
    pu.unit_name,
    pu.min_quantity,
    pu.max_quantity,
    COALESCE(SUM(sb.current_quantity), 0) AS total_quantity,
    COUNT(sb.location_code) AS location_count
FROM products p
JOIN product_units pu ON pu.product_id = p.id
LEFT JOIN stock_balances sb ON sb.product_id = p.id AND sb.unit_name = pu.unit_name
WHERE p.actif = 1
GROUP BY p.id, pu.unit_name;

-- Marge par produit
CREATE VIEW v_product_margins AS
SELECT
    p.id AS product_id,
    p.nom AS product_name,
    pp.prix_achat AS purchase_price,
    pp.prix_vente AS sale_price,
    pp.marge,
    pp.marge_percentage
FROM products p
JOIN product_pricing pp ON pp.product_id = p.id
WHERE p.actif = 1;

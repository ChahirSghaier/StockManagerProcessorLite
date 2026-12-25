'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  createInitialPreviewState,
  PREVIEW_LOCATION_POLICY,
  PREVIEW_TAX_DEFINITIONS,
} = require('./server-fixtures.cjs');
const {
  renderCorporatePdf,
  renderThermalPdf,
  renderCsv,
} = require('./server-pdf.cjs');

/**
 * SMP Lite — Node.js Preview Server
 *
 * Serves the compiled Angular 17 SPA (`MyStocky/dist/my-stocky/browser`) and
 * provides an isolated, in-memory demo API surface whose dashboards, report
 * previews, detail pages and PDF/CSV exports all compute from the exact same
 * reconciled records in `server-fixtures.cjs`.
 */

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const STATIC_DIR = path.join(__dirname, 'MyStocky', 'dist', 'my-stocky', 'browser');

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Helpers ────────────────────────────────────────────────────────────────
const nowIso = () => new Date().toISOString();
const uid = (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const fmtTnd = (n) => `${Number(n || 0).toFixed(3)} ${state.company.currency || 'TND'}`;
const fmtNum = (n, d = 0) => Number(n || 0).toFixed(d);

function paginate(items, pageRaw, pageSizeRaw) {
  const page = Math.max(0, Number(pageRaw ?? 0) || 0);
  const pageSize = Math.max(1, Math.min(200, Number(pageSizeRaw ?? 20) || 20));
  const totalElements = items.length;
  const totalPages = Math.max(1, Math.ceil(totalElements / pageSize));
  const start = page * pageSize;
  const content = items.slice(start, start + pageSize);
  return {
    content,
    page,
    pageSize,
    number: page,
    size: pageSize,
    totalElements,
    totalPages,
    hasNext: start + pageSize < totalElements,
    hasPrevious: page > 0,
    first: page === 0,
    last: start + pageSize >= totalElements,
    empty: content.length === 0,
  };
}

function matchesSearch(obj, query) {
  if (!query || !String(query).trim()) return true;
  const q = String(query).trim().toLowerCase();
  return JSON.stringify(obj).toLowerCase().includes(q);
}

function normalizeStatusFilter(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toUpperCase();
  if (s === 'ALL') return null;
  if (s === 'PAID' || s === 'PAYEE') return 'PAYEE';
  if (s === 'PARTIALLY_PAID' || s === 'PARTIELLEMENT_PAYEE') return 'PARTIELLEMENT_PAYEE';
  if (s === 'UNPAID' || s === 'EN_ATTENTE') return 'EN_ATTENTE';
  return s;
}

function filterInvoices({ type, status, origin, sessionId, agentId, customerId, supplierId, dateFrom, dateTo, search } = {}) {
  let list = state.invoices.slice();
  if (type) list = list.filter((i) => String(i.type).toUpperCase() === String(type).toUpperCase());
  const st = normalizeStatusFilter(status);
  if (st) list = list.filter((i) => normalizeStatusFilter(i.statut) === st);
  if (origin && String(origin).toUpperCase() !== 'ALL') {
    list = list.filter((i) => String(i.origin || (i.sessionId ? 'SESSION' : 'OUT_OF_SESSION')).toUpperCase() === String(origin).toUpperCase());
  }
  if (sessionId) list = list.filter((i) => String(i.sessionId || '') === String(sessionId));
  if (agentId) list = list.filter((i) => String(i.agentId || '') === String(agentId));
  if (customerId != null && customerId !== '') {
    list = list.filter((i) => String(i.acheteur?.customerId ?? '') === String(customerId));
  }
  if (supplierId) {
    list = list.filter((i) => String(i.fournisseurId || '') === String(supplierId));
  }
  if (dateFrom) list = list.filter((i) => (i.dateEmission || '') >= dateFrom);
  if (dateTo) list = list.filter((i) => (i.dateEmission || '') <= dateTo);
  if (search) list = list.filter((i) => matchesSearch(i, search));
  return list;
}

function filterByDateRange(items, dateField, from, to) {
  let list = items.slice();
  if (from) list = list.filter((x) => String(x[dateField] || '').slice(0, 10) >= from);
  if (to) list = list.filter((x) => String(x[dateField] || '').slice(0, 10) <= to);
  return list;
}

// ─── Isolated In-Memory Preview State ───────────────────────────────────────
const startedAt = Date.now();
const state = createInitialPreviewState();

function flattenLocations(nodes = state.locations, out = []) {
  for (const n of nodes) {
    out.push({
      id: n.id,
      code: n.code,
      label: n.label,
      type: n.type,
      kind: n.kind,
      active: n.active,
      configured: n.configured !== false,
      parentCode: n.parentCode ?? null,
      displayOrder: n.displayOrder,
    });
    if (n.children && n.children.length) flattenLocations(n.children, out);
  }
  return out;
}

function resolveUserFromToken(rawToken) {
  const token = String(rawToken || '').replace(/^Bearer\s+/i, '').trim();
  if (!token.startsWith('demo-token-')) return null;
  const parts = token.split('-');
  const userId = parts.slice(2, -1).join('-');
  return state.users.find((u) => u.id === userId && u.active !== false) || null;
}

function recordAuditEvent(actor, {
  action,
  category = 'BUSINESS',
  entityType = 'SYSTEM',
  entityId = null,
  reference = null,
  result = 'SUCCESS',
  details = '',
  changes = null,
  partial = false,
} = {}) {
  const entry = {
    id: uid('aud'),
    action,
    category,
    entity: entityType,
    entityType,
    entityId: entityId || reference || '—',
    reference: reference || entityId || '—',
    userId: actor?.id || 'anonymous',
    user: actor?.fullName || actor?.username || 'Système',
    role: actor?.role || 'ANONYMOUS',
    result,
    status: result,
    timestamp: nowIso(),
    details,
    changes,
    partial: Boolean(partial),
    source: 'audit_log',
  };
  state.audits.unshift(entry);
  return entry;
}

function periodBounds(periodRaw) {
  const p = String(periodRaw || 'month').toLowerCase();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  if (p === 'today') return { key: 'today', from: today, to: today, days: 1 };
  if (p === 'week') {
    const d = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
    return { key: 'week', from: d, to: today, days: 7 };
  }
  if (p === 'quarter') {
    const d = new Date(Date.now() - 89 * 86400000).toISOString().slice(0, 10);
    return { key: 'quarter', from: d, to: today, days: 90 };
  }
  const d = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  return { key: 'month', from: d, to: today, days: 30 };
}

function isAdminUser(user) {
  return String(user?.role || '').toUpperCase() === 'ADMIN';
}

function denyForbidden(req, res, reason, entityType = 'API', entityId = null) {
  recordAuditEvent(req.user, {
    action: 'ACCESS_DENIED',
    category: 'SECURITY',
    entityType,
    entityId: entityId || req.originalUrl,
    reference: `${req.method} ${req.path}`,
    result: 'DENIED',
    details: reason,
  });
  return res.status(403).json({
    error: 'Forbidden',
    message: reason,
    code: 'FORBIDDEN',
  });
}

function makeInvoiceSummary(list = state.invoices) {
  const sales = list.filter((i) => i.type === 'VENTE');
  const totalTtc = Math.round(list.reduce((s, i) => s + Number(i.montantTTC || 0), 0) * 1000) / 1000;
  const totalNet = Math.round(list.reduce((s, i) => s + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0) * 1000) / 1000;
  const totalPaid = Math.round(list.reduce((s, i) => s + Number(i.montantPaye || 0), 0) * 1000) / 1000;
  const activeReturns = list.reduce((s, i) => s + (i.historiqueRetours || []).filter((r) => r.actif !== false).length, 0);
  const returnedAmount = list.reduce(
    (s, i) => s + (i.historiqueRetours || []).filter((r) => r.actif !== false).reduce((rs, r) => rs + Number(r.montantAvoir ?? r.montantTtcRetour ?? 0), 0),
    0
  );
  return {
    totalCount: list.length,
    totalTtc,
    totalNet,
    totalPaid,
    remainingAmount: Math.max(0, Math.round((totalNet - totalPaid) * 1000) / 1000),
    pendingPayments: sales.filter((i) => normalizeStatusFilter(i.statut) !== 'PAYEE').length,
    stockInvoices: list.filter((i) => i.stockImpacting).length,
    activeReturns,
    returnedAmount: Math.round(returnedAmount * 1000) / 1000,
    sessionCount: list.filter((i) => i.origin === 'SESSION').length,
    outOfSessionCount: list.filter((i) => i.origin !== 'SESSION').length,
    legacyUnassignedCount: 0,
  };
}

function computeSessionsSummary(sessionsList = state.sessions) {
  return {
    total: sessionsList.length,
    open: sessionsList.filter((s) => s.status === 'OPEN').length,
    scheduled: sessionsList.filter((s) => s.status === 'SCHEDULED').length,
    closed: sessionsList.filter((s) => s.status === 'CLOSED').length,
    cancelled: sessionsList.filter((s) => s.status === 'CANCELLED').length,
    present: sessionsList.filter((s) => s.presenceStatus === 'PRESENT').length,
    absent: sessionsList.filter((s) => s.presenceStatus === 'ABSENT').length,
    suspended: sessionsList.filter((s) => s.presenceStatus === 'SUSPENDED').length,
    autoClosed: sessionsList.filter((s) => s.autoClosed).length,
    totalInvoices: sessionsList.reduce((s, x) => s + Number(x.salesInvoiceCount || 0), 0),
    totalPayments: sessionsList.reduce((s, x) => s + Number(x.paymentCount || 0), 0),
    totalReturns: sessionsList.reduce((s, x) => s + Number(x.returnCount || 0), 0),
    totalRevenue: Math.round(sessionsList.reduce((s, x) => s + Number(x.totalRevenue || 0), 0) * 1000) / 1000,
  };
}

function computeSalesMetrics(salesList) {
  const totalInvoices = salesList.length;
  const totalRevenue = Math.round(salesList.reduce((s, i) => s + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0) * 1000) / 1000;
  const totalCollected = Math.round(salesList.reduce((s, i) => s + Number(i.montantPaye || 0), 0) * 1000) / 1000;
  const remainingToCollect = Math.round(salesList.reduce((s, i) => s + Number(i.resteAPayer || 0), 0) * 1000) / 1000;
  const pendingInvoices = salesList.filter((i) => normalizeStatusFilter(i.statut) !== 'PAYEE').length;
  const returnsList = salesList.flatMap((i) => (i.historiqueRetours || []).filter((r) => r.actif !== false));
  const returnsAmount = Math.round(returnsList.reduce((s, r) => s + Number(r.montantAvoir || 0), 0) * 1000) / 1000;

  let grossCost = 0;
  let valuatedCount = 0;
  for (const inv of salesList) {
    let invHasCost = true;
    let invCost = 0;
    for (const l of inv.lignes || []) {
      const p = state.products.find((x) => x.id === l.produitId);
      if (p?.pricing?.prixAchat != null) {
        invCost += Number(p.pricing.prixAchat) * Number(l.quantite || 0);
      } else {
        invHasCost = false;
      }
    }
    if (invHasCost && (inv.lignes || []).length) {
      grossCost += invCost;
      valuatedCount++;
    }
  }
  const grossProfit = Math.round((totalRevenue - grossCost) * 1000) / 1000;
  const grossMarginRate = totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 1000) / 10 : 0;
  const paymentRatePercent = totalRevenue > 0 ? Math.round((totalCollected / totalRevenue) * 1000) / 10 : 0;

  return {
    totalInvoices,
    totalRevenue,
    totalCollected,
    remainingToCollect,
    returnsCount: returnsList.length,
    returnsAmount,
    pendingInvoices,
    averageTicket: totalInvoices ? Math.round((totalRevenue / totalInvoices) * 1000) / 1000 : 0,
    grossProfit,
    grossMarginRate,
    valuatedInvoicesCount: valuatedCount,
    totalPaidInvoicesCount: totalInvoices - pendingInvoices,
    isPartialMargin: valuatedCount < totalInvoices,
    paymentRatePercent,
  };
}

function buildActivityFeed({ user, date, timeFrom, timeTo, type, status, userId } = {}) {
  const admin = isAdminUser(user);
  const targetDate = date || nowIso().slice(0, 10);
  const scopedUserId = admin ? (userId || null) : user?.id;
  const events = [];

  for (const inv of state.invoices) {
    if (!admin && inv.agentId !== scopedUserId) continue;
    if (admin && scopedUserId && inv.agentId !== scopedUserId) continue;
    const invDate = String(inv.dateCreation || inv.dateEmission || '').slice(0, 10);
    if (targetDate !== 'ALL' && invDate === targetDate) {
      events.push({
        id: `act-inv-${inv.id}`,
        timestamp: inv.dateCreation || `${inv.dateEmission}T09:00:00.000Z`,
        type: inv.type === 'ACHAT' ? 'PURCHASE_INVOICE' : 'SALE_INVOICE',
        category: 'SALES',
        reference: inv.numeroFacture || inv.id,
        entityType: 'FACTURE',
        entityId: inv.id,
        route: `/app/invoices/sale/${inv.id}`,
        description: `${inv.type === 'ACHAT' ? 'Facture achat' : 'Vente'} ${inv.numeroFacture || inv.id} — ${inv.acheteur?.nom || inv.fournisseur || 'Passager'}`,
        amount: Number(inv.netAEncaisser ?? inv.montantTTC ?? 0),
        userId: inv.agentId || null,
        user: inv.agentName || 'Système',
        status: inv.statut || 'OK',
      });
    }
    for (const p of inv.historiquePaiements || []) {
      const pDate = String(p.datePaiement || '').slice(0, 10);
      if (targetDate !== 'ALL' && pDate !== targetDate) continue;
      events.push({
        id: `act-pay-${p.id}`,
        timestamp: p.datePaiement,
        type: 'PAYMENT',
        category: 'FINANCE',
        reference: p.id,
        entityType: 'FACTURE',
        entityId: inv.id,
        route: `/app/invoices/sale/${inv.id}`,
        description: `Paiement ${p.modePaiement} sur ${inv.numeroFacture || inv.id}`,
        amount: Number(p.montant || 0),
        userId: inv.agentId || null,
        user: inv.agentName || 'Système',
        status: p.statut || 'PAID',
      });
    }
    for (const r of inv.historiqueRetours || []) {
      const rDate = String(r.dateRetour || '').slice(0, 10);
      if (targetDate !== 'ALL' && rDate !== targetDate) continue;
      events.push({
        id: `act-ret-${r.id}`,
        timestamp: r.dateRetour,
        type: 'RETURN',
        category: 'SALES',
        reference: r.id,
        entityType: 'FACTURE',
        entityId: inv.id,
        route: `/app/invoices/returns/${inv.id}`,
        description: `Retour ${r.quantite} ${r.unite || ''} — ${r.nomProduit || ''} (${inv.numeroFacture || inv.id})`,
        amount: -Math.abs(Number(r.montantTtcRetour ?? r.montantAvoir ?? 0)),
        userId: inv.agentId || null,
        user: inv.agentName || 'Système',
        status: r.actif === false ? 'CANCELLED' : 'COMPLETED',
      });
    }
  }

  for (const m of state.movements || []) {
    const u = state.users.find((x) => x.fullName === m.user || x.id === m.userId);
    const mUserId = m.userId || u?.id || null;
    if (!admin && mUserId !== scopedUserId) continue;
    if (admin && scopedUserId && mUserId !== scopedUserId) continue;
    const mDate = String(m.timestamp || m.createdAt || '').slice(0, 10);
    if (targetDate !== 'ALL' && mDate !== targetDate) continue;
    events.push({
      id: `act-mov-${m.id}`,
      timestamp: m.timestamp || m.createdAt,
      type: `STOCK_${String(m.type || 'MOVE').toUpperCase()}`,
      category: 'STOCK',
      reference: m.reference || m.id,
      entityType: 'PRODUIT',
      entityId: m.productId,
      route: admin ? '/app/stock/audit' : '/app/products',
      description: `${m.productName} (${m.quantityDelta > 0 ? '+' : ''}${m.quantityDelta} ${m.unit}) · ${m.locationCode || ''}`,
      amount: null,
      userId: mUserId,
      user: m.user || 'Système',
      status: 'COMPLETED',
    });
  }

  if (admin) {
    for (const po of state.purchaseOrders || []) {
      for (const rc of po.receiptHistory || []) {
        const rDate = String(rc.receivedAt || '').slice(0, 10);
        if (targetDate !== 'ALL' && rDate !== targetDate) continue;
        const ru = state.users.find((x) => x.fullName === rc.receivedBy);
        if (scopedUserId && ru?.id !== scopedUserId) continue;
        events.push({
          id: `act-rcp-${rc.id}`,
          timestamp: rc.receivedAt,
          type: 'RECEIVING',
          category: 'PURCHASES',
          reference: po.id,
          entityType: 'PURCHASE_ORDER',
          entityId: po.id,
          route: `/app/stock/receiving/${po.id}`,
          description: `Réception ${rc.quantityReceived} ${rc.unit} (${rc.baseQuantityAdded} ${rc.baseUnit}) — ${rc.productName}`,
          amount: null,
          userId: ru?.id || null,
          user: rc.receivedBy || 'Système',
          status: 'COMPLETED',
        });
      }
    }
  }

  for (const s of state.sessions || []) {
    if (!admin && s.agentId !== scopedUserId) continue;
    if (admin && scopedUserId && s.agentId !== scopedUserId) continue;
    if (s.openedAt && (targetDate === 'ALL' || String(s.openedAt).slice(0, 10) === targetDate)) {
      events.push({
        id: `act-sopen-${s.id}`,
        timestamp: s.openedAt,
        type: 'SESSION_OPEN',
        category: 'SESSION',
        reference: s.id,
        entityType: 'SESSION',
        entityId: s.id,
        route: `/app/sessions/${s.id}`,
        description: `Ouverture de session — ${s.agentName}`,
        amount: s.openingCash != null ? Number(s.openingCash) : null,
        userId: s.agentId,
        user: s.agentName,
        status: 'OPEN',
      });
    }
    if (s.closedAt && (targetDate === 'ALL' || String(s.closedAt).slice(0, 10) === targetDate)) {
      events.push({
        id: `act-sclose-${s.id}`,
        timestamp: s.closedAt,
        type: 'SESSION_CLOSE',
        category: 'SESSION',
        reference: s.id,
        entityType: 'SESSION',
        entityId: s.id,
        route: `/app/sessions/${s.id}`,
        description: `Clôture de session — ${s.agentName}${s.closeNote ? ' (' + s.closeNote + ')' : ''}`,
        amount: s.declaredCash != null ? Number(s.declaredCash) : null,
        userId: s.agentId,
        user: s.agentName,
        status: 'CLOSED',
      });
    }
  }

  let filtered = events.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
  if (timeFrom) {
    filtered = filtered.filter((e) => String(e.timestamp || '').slice(11, 16) >= timeFrom);
  }
  if (timeTo) {
    filtered = filtered.filter((e) => String(e.timestamp || '').slice(11, 16) <= timeTo);
  }
  if (type && type !== 'ALL') {
    const t = String(type).toUpperCase();
    filtered = filtered.filter((e) => String(e.type).toUpperCase() === t || String(e.category).toUpperCase() === t);
  }
  if (status && status !== 'ALL') {
    const st = String(status).toUpperCase();
    filtered = filtered.filter((e) => String(e.status).toUpperCase().includes(st));
  }
  return filtered;
}

function buildDashboardData(user = null, period = 'month') {
  const admin = !user || isAdminUser(user);
  const bounds = periodBounds(period);
  const allSales = filterInvoices({ type: 'VENTE', dateFrom: bounds.from, dateTo: bounds.to });
  const sales = admin ? allSales : allSales.filter((i) => i.agentId === user.id);
  const purchases = admin ? filterInvoices({ type: 'ACHAT', dateFrom: bounds.from, dateTo: bounds.to }) : [];
  const sessions = admin ? state.sessions : state.sessions.filter((s) => s.agentId === user.id);
  const sm = computeSalesMetrics(sales);
  const monthlyPurchases = Math.round(purchases.reduce((s, i) => s + Number(i.montantTTC || 0), 0) * 1000) / 1000;
  const totalStockValue = admin
    ? Math.round(state.products.reduce((s, p) => s + Number(p.valeurStock || 0), 0) * 1000) / 1000
    : 0;
  const feed = buildActivityFeed({ user: user || { role: 'ADMIN' }, date: 'ALL' }).slice(0, 12);

  return {
    scope: admin ? 'GLOBAL' : 'PERSONAL',
    period: bounds.key,
    periodFrom: bounds.from,
    periodTo: bounds.to,
    statistics: {
      totalProducts: state.products.length,
      totalStockValue: admin ? totalStockValue : undefined,
      pendingInvoices: sm.pendingInvoices,
      monthlyRevenue: sm.totalRevenue,
      salesInvoicesCount: sm.totalInvoices,
      monthlySalesRevenue: sm.totalRevenue,
      monthlyGrossProfit: admin ? sm.grossProfit : undefined,
      monthlyNetCashFlow: admin ? Math.round((sm.totalCollected - monthlyPurchases) * 1000) / 1000 : undefined,
      purchaseInvoicesCount: admin ? purchases.length : undefined,
      monthlyPurchases: admin ? monthlyPurchases : undefined,
    },
    financial: {
      collectedAmount: sm.totalCollected,
      remainingToCollect: sm.remainingToCollect,
      returnsCount: sm.returnsCount,
      returnsAmount: sm.returnsAmount,
    },
    sessionsSummary: computeSessionsSummary(sessions),
    recentActivities: feed.map((e) => ({
      id: e.id,
      type: e.type,
      description: e.description,
      timestamp: e.timestamp,
      user: e.user,
      status: e.status,
      route: e.route,
    })),
    metrics: {
      productsChangePercent: 12,
      stockChangePercent: 8,
      invoicesChangePercent: 15,
      revenueChangePercent: 18,
      salesInvoicesChangePercent: 14,
      grossProfitChangePercent: 11,
      purchaseInvoicesChangePercent: 5,
    },
    kpiIndicatifs: {
      grossMarginRatePercent: admin ? sm.grossMarginRate : null,
      marginValuatedCount: admin ? sm.valuatedInvoicesCount : null,
      marginTotalCount: admin ? sm.totalInvoices : null,
      marginDataPartial: admin ? sm.isPartialMargin : false,
      paymentRatePercent: sm.paymentRatePercent,
      averageTicketTtc: sm.averageTicket,
      stockCoverageDays: admin ? 42 : null,
    },
  };
}

function buildSessionDetail(sessionId) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) return null;
  const invs = state.invoices.filter((i) => i.sessionId === session.id);
  const pays = invs.flatMap((i) => (i.historiquePaiements || []).map((p) => ({
    invoiceId: i.id,
    numeroFacture: i.numeroFacture,
    modePaiement: p.modePaiement,
    montant: p.montant,
    cumulPaye: p.cumulPaye ?? p.montant,
    resteApresPaiement: p.resteApresPaiement ?? i.resteAPayer,
    reference: p.id,
    datePaiement: p.datePaiement,
  })));
  const rets = invs.flatMap((i) => i.historiqueRetours || []);
  const activity = [
    ...(session.openedAt ? [{ id: `ev-open-${session.id}`, sessionId: session.id, eventType: 'SESSION_OPEN', label: 'Ouverture de session', details: session.agentName, timestamp: session.openedAt }] : []),
    ...invs.map((i) => ({ id: `ev-inv-${i.id}`, sessionId: session.id, eventType: 'INVOICE_CREATED', entityType: 'FACTURE', entityId: i.id, label: `Facture ${i.numeroFacture}`, details: i.acheteur?.nom || 'Client passager', amount: i.netAEncaisser ?? i.montantTTC, timestamp: i.dateCreation })),
    ...(session.closedAt ? [{ id: `ev-close-${session.id}`, sessionId: session.id, eventType: 'SESSION_CLOSE', label: 'Clôture de session', details: session.closeNote || 'Clôture enregistrée', timestamp: session.closedAt }] : []),
  ].sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));

  if (session.legacySnapshot) {
    return {
      session,
      invoices: paginate([], 0, 10),
      payments: paginate([], 0, 10),
      returns: paginate([], 0, 10),
      activity: paginate(activity, 0, 20),
      firstActivityAt: session.openedAt || null,
      lastActivityAt: session.closedAt || null,
      totalSold: undefined,
      totalCollected: undefined,
      remainingToCollect: undefined,
    };
  }

  return {
    session,
    invoices: paginate(invs, 0, 20),
    payments: paginate(pays, 0, 20),
    returns: paginate(rets, 0, 20),
    activity: paginate(activity, 0, 30),
    firstActivityAt: invs.length ? invs[invs.length - 1].dateCreation : session.openedAt,
    lastActivityAt: invs.length ? invs[0].dateCreation : session.openedAt,
    totalSold: Math.round(invs.reduce((s, i) => s + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0) * 1000) / 1000,
    totalCollected: Math.round(invs.reduce((s, i) => s + Number(i.montantPaye || 0), 0) * 1000) / 1000,
    remainingToCollect: Math.round(invs.reduce((s, i) => s + Number(i.resteAPayer || 0), 0) * 1000) / 1000,
  };
}

function buildReportPreviewPayload(q = {}, user = null) {
  const admin = !user || isAdminUser(user);
  const agentScopeId = admin ? (q.agentId || undefined) : user.id;
  const sales = filterInvoices({
    type: 'VENTE',
    status: q.salesStatus,
    dateFrom: q.salesDateFrom,
    dateTo: q.salesDateTo,
    agentId: agentScopeId,
  });
  const sm = computeSalesMetrics(sales);
  const payments = sales.flatMap((i) => (i.historiquePaiements || []).map((p) => ({ ...p, numeroFacture: i.numeroFacture, client: i.acheteur?.nom || 'Passager' })));
  const scopedSessions = admin ? state.sessions : state.sessions.filter((s) => s.agentId === user.id);
  const sessSum = computeSessionsSummary(scopedSessions);

  const personalPayload = {
    scope: admin ? 'GLOBAL' : 'PERSONAL',
    sales: {
      totalInvoices: sm.totalInvoices,
      totalRevenue: sm.totalRevenue,
      totalCollected: sm.totalCollected,
      remainingToCollect: sm.remainingToCollect,
      returnsAmount: sm.returnsAmount,
      grossProfit: admin ? sm.grossProfit : undefined,
      grossMarginRate: admin ? sm.grossMarginRate : undefined,
      valuatedInvoicesCount: admin ? sm.valuatedInvoicesCount : undefined,
      totalPaidInvoicesCount: sm.totalPaidInvoicesCount,
      isPartialMargin: admin ? sm.isPartialMargin : false,
      pendingInvoices: sm.pendingInvoices,
      averageTicket: sm.averageTicket,
      rows: sales.map((i) => ({
        reference: i.numeroFacture,
        date: i.dateEmission,
        partner: i.acheteur?.nom || 'Passager',
        status: i.statut,
        totalTtc: i.netAEncaisser ?? i.montantTTC,
        paid: i.montantPaye,
        remaining: i.resteAPayer,
      })),
    },
    finance: {
      totalInvoiced: sm.totalRevenue,
      totalCollected: sm.totalCollected,
      remainingToCollect: sm.remainingToCollect,
      returnsAmount: sm.returnsAmount,
      paymentCount: payments.length,
      paymentRatePercent: sm.paymentRatePercent,
      rows: payments.map((p) => ({
        reference: p.id,
        invoice: p.numeroFacture,
        date: String(p.datePaiement || '').slice(0, 10),
        method: p.modePaiement,
        amount: p.montant,
        remaining: p.resteApresPaiement ?? 0,
      })),
    },
    sessions: {
      ...sessSum,
      rows: scopedSessions.map((s) => ({
        id: s.id,
        agent: s.agentName,
        date: s.sessionDate,
        status: s.status,
        invoices: s.salesInvoiceCount ?? 0,
        collected: s.legacySnapshot ? null : (s.totalRevenue ?? 0),
        legacy: !!s.legacySnapshot,
      })),
    },
  };

  if (!admin) {
    return personalPayload;
  }

  const purchases = filterInvoices({ type: 'ACHAT', dateFrom: q.salesDateFrom, dateTo: q.salesDateTo });
  let prods = state.products.slice();
  if (String(q.productsActiveOnly) === 'true') prods = prods.filter((p) => p.actif !== false);
  if (q.productsStockMin != null && q.productsStockMin !== '') {
    const min = Number(q.productsStockMin);
    if (Number.isFinite(min)) prods = prods.filter((p) => Number(p.stockTotal || 0) >= min);
  }
  const totalStockValue = Math.round(prods.reduce((s, p) => s + Number(p.valeurStock || 0), 0) * 1000) / 1000;
  const totalCommercialValue = Math.round(prods.reduce((s, p) => s + Number(p.valeurCommerciale || 0), 0) * 1000) / 1000;
  const avgMargin = totalCommercialValue > 0 ? Math.round(((totalCommercialValue - totalStockValue) / totalCommercialValue) * 1000) / 10 : 0;

  let audits = filterByDateRange(state.audits, 'timestamp', q.auditDateFrom, q.auditDateTo);
  if (q.auditAction) {
    const act = String(q.auditAction).trim().toLowerCase();
    audits = audits.filter((a) => String(a.action || '').toLowerCase().includes(act));
  }
  const timestamps = audits.map((a) => a.timestamp).filter(Boolean).sort();

  return {
    ...personalPayload,
    purchases: {
      totalOrders: purchases.length,
      totalPurchases: Math.round(purchases.reduce((s, i) => s + Number(i.montantTTC || 0), 0) * 1000) / 1000,
      suppliersCount: state.suppliers.length,
      rows: purchases.map((i) => ({
        reference: i.numeroFacture,
        date: i.dateEmission,
        supplier: i.fournisseur || i.vendeur?.nom || '-',
        status: i.statut,
        totalTtc: i.montantTTC,
      })),
    },
    products: {
      totalProducts: prods.length,
      totalStockValue,
      totalCommercialValue,
      grossMarginRate: avgMargin,
      stockCoverageDays: 42,
      lowStockCount: prods.filter((p) => p.statut === 'LOW_STOCK').length,
      outOfStockCount: prods.filter((p) => p.stockTotal <= 0).length,
      rows: prods.map((p) => ({
        sku: p.sku,
        name: p.nom,
        category: p.categorie,
        stock: p.stockTotal,
        unit: p.unitHierarchy?.baseUnit || 'PIECE',
        status: p.statut,
        valuation: p.valeurStock,
      })),
    },
    inventory: {
      totalSessions: state.inventorySessions.length,
      inProgress: state.inventorySessions.filter((x) => x.status === 'IN_PROGRESS').length,
      varianceCount: state.inventorySessions.reduce((s, x) => s + Number(x.varianceCount || 0), 0),
      rows: state.inventorySessions.map((x) => ({
        code: x.code,
        location: x.locationLabel,
        status: x.status,
        counted: `${x.countedItems}/${x.totalItems}`,
        variances: x.varianceCount,
        date: String(x.startedAt || '').slice(0, 10),
      })),
    },
    audit: {
      totalEvents: audits.length,
      periodStart: timestamps[0] || null,
      periodEnd: timestamps[timestamps.length - 1] || null,
      rows: audits.map((a) => ({
        id: a.id,
        date: String(a.timestamp || '').slice(0, 16).replace('T', ' '),
        action: a.action,
        entity: a.entityId || a.entity,
        user: a.user,
        details: a.details,
      })),
    },
  };
}

// ─── API Routes ─────────────────────────────────────────────────────────────
const api = express.Router();

api.use((req, res, next) => {
  res.setHeader('X-SMP-Mode', 'preview-in-memory');
  const publicPaths = new Set([
    '/setup/status',
    '/setup/company',
    '/setup/admin',
    '/setup/location',
    '/setup/finalize',
    '/system/health',
    '/auth/login',
    '/auth/validate',
  ]);
  if (publicPaths.has(req.path)) return next();

  const user = resolveUserFromToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentification requise pour accéder à cette ressource.',
      code: 'UNAUTHORIZED',
    });
  }
  req.user = user;

  // Enforce strict ADMIN-only route namespaces on the server
  const p = req.path;
  if (
    p.startsWith('/admin/') ||
    p === '/audits' ||
    p.startsWith('/audits/') ||
    p === '/export/audits' ||
    p === '/export/purchases' ||
    p === '/export/produits' ||
    p === '/export/inventory' ||
    p.startsWith('/dashboard/product-profitability') ||
    p.startsWith('/dashboard/dead-stock') ||
    p.startsWith('/dashboard/rotation-stock') ||
    p.startsWith('/dashboard/abc-analysis') ||
    p.startsWith('/dashboard/product-health') ||
    p.startsWith('/dashboard/recommendations')
  ) {
    if (!isAdminUser(user)) {
      return denyForbidden(req, res, 'Accès réservé aux administrateurs.', 'ROUTE', p);
    }
  }
  return next();
});

// Setup & Health
api.get('/setup/status', (_req, res) => res.json({ ...state.setup, previewMode: true }));
api.get('/setup/company', (_req, res) => res.json(state.company));
api.post('/setup/company', (req, res) => {
  state.company = { ...state.company, ...req.body };
  state.setup.companySetupExists = true;
  state.setup.country = state.company.country;
  state.setup.currency = state.company.currency;
  state.setup.defaultTaxRate = Number(state.company.vatRate || 19) / 100;
  res.json({ ...state.setup, previewMode: true });
});
api.post('/setup/admin', (req, res) => {
  const { username, password, fullName, email, preferredLanguage, gender } = req.body || {};
  if (username && !state.users.find((u) => u.username === username)) {
    state.users.unshift({
      id: uid('usr'), username, password: password || 'admin', fullName: fullName || username,
      email: email || '', role: 'ADMIN', active: true, preferredLanguage: preferredLanguage || 'fr',
      gender: gender || 'MALE', createdAt: nowIso(),
    });
  }
  state.setup.adminExists = true;
  res.json({ ...state.setup, previewMode: true });
});
api.post('/setup/location', (_req, res) => res.json({ ...state.setup, previewMode: true }));
api.post('/setup/finalize', (_req, res) => {
  state.setup.completed = true;
  state.setup.setupRequired = false;
  state.setup.state = 'READY';
  res.json({ ...state.setup, previewMode: true });
});

api.get('/admin/company', (_req, res) => res.json(state.company));
api.put('/admin/company', (req, res) => {
  state.company = { ...state.company, ...req.body };
  res.json(state.company);
});

api.get('/system/health', (_req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: 'UP',
    previewMode: true,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    dbStatus: 'IN_MEMORY_PREVIEW',
    memory: {
      heapUsedMb: Math.round(mem.heapUsed / 1048576),
      heapMaxMb: Math.round(mem.heapTotal / 1048576),
      heapPercent: Math.min(100, Math.round((mem.heapUsed / Math.max(1, mem.heapTotal)) * 100)),
      nonHeapUsedMb: Math.round(mem.rss / 1048576),
    },
    disk: { freeGb: 10, totalGb: 20, usedPercent: 50 },
    activeThreads: 1,
    warnings: ['In-memory preview backend active (Java/SQLite backend replaced for Node.js runtime)'],
    jvmVersion: `Node.js ${process.version}`,
    osInfo: `${process.platform} ${process.arch}`,
  });
});

// Auth
api.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const found = state.users.find(
    (u) => u.username.toLowerCase() === String(username || '').trim().toLowerCase() && u.active !== false
  );
  if (!found || (found.password && password !== found.password)) {
    recordAuditEvent({ id: found?.id || 'unknown', fullName: String(username || 'Inconnu'), role: found?.role || 'UNKNOWN' }, {
      action: 'LOGIN_FAILED',
      category: 'SECURITY',
      entityType: 'AUTH',
      entityId: String(username || 'unknown'),
      result: 'FAILURE',
      details: 'Tentative de connexion refusée (identifiants invalides)',
    });
    return res.status(401).json({ message: 'Invalid credentials' });
  }
  const token = `demo-token-${found.id}-${Date.now()}`;
  recordAuditEvent(found, {
    action: 'LOGIN_SUCCESS',
    category: 'SECURITY',
    entityType: 'AUTH',
    entityId: found.id,
    reference: found.username,
    result: 'SUCCESS',
    details: `Connexion réussie (${found.role})`,
  });
  return res.json({
    token,
    user: {
      id: found.id,
      username: found.username,
      fullName: found.fullName,
      role: found.role,
      preferredLanguage: found.preferredLanguage || 'fr',
      gender: found.gender || 'MALE',
    },
  });
});
api.post('/auth/validate', (req, res) => {
  const token = req.body?.token || req.headers.authorization || '';
  const user = resolveUserFromToken(token);
  if (!user) return res.json({ valid: false });
  return res.json({ valid: true, username: user.username, role: user.role, userId: user.id });
});

// Workspace & Dashboard
api.get('/workspace/summary', (req, res) => {
  const admin = isAdminUser(req.user);
  const sales = filterInvoices({ type: 'VENTE', agentId: admin ? undefined : req.user.id });
  const sm = computeSalesMetrics(sales);
  const alertsCount = state.products.filter((p) => p.statut === 'LOW_STOCK' || p.stockTotal <= 0).length;
  const scopedSessions = admin ? state.sessions : state.sessions.filter((s) => s.agentId === req.user.id);
  const scopedInvoicesCount = admin ? state.invoices.length : sales.length;
  res.json({
    scope: admin ? 'GLOBAL' : 'PERSONAL',
    stats: {
      monthlyRevenue: sm.totalRevenue,
      salesInvoicesCount: sm.totalInvoices,
      ...(admin ? { auditEvents: state.audits.length } : {}),
    },
    enterprise: {
      customersCount: state.customers.length,
      ...(admin ? { suppliersCount: state.suppliers.length } : {}),
      pendingInvoices: sm.pendingInvoices,
      totalInvoices: scopedInvoicesCount,
    },
    stock: {
      productsCount: state.products.length,
      categoriesCount: state.categories.length,
      locationsCount: flattenLocations().length,
      alertsCount,
    },
    sessions: {
      totalSessions: scopedSessions.length,
      openSessions: scopedSessions.filter((s) => s.status === 'OPEN').length,
      ...(admin ? { agentsCount: state.users.filter((u) => u.role === 'AGENT').length } : {}),
    },
    ...(admin
      ? {
          dataExchange: {
            backupsCount: state.backups.length,
            operationsCount: state.exchangeHistory.length,
            lastBackupAt: state.backups[0]?.createdAt ?? null,
          },
        }
      : {}),
  });
});

api.get('/activity/today', (req, res) => {
  const admin = isAdminUser(req.user);
  if (!admin && req.query.userId && String(req.query.userId) !== String(req.user.id)) {
    return denyForbidden(req, res, "Impossible de consulter l'activité d'un autre utilisateur.", 'ACTIVITY', String(req.query.userId));
  }
  const dateParam = req.query.date ? String(req.query.date) : nowIso().slice(0, 10);
  const items = buildActivityFeed({
    user: req.user,
    date: dateParam,
    timeFrom: req.query.timeFrom || undefined,
    timeTo: req.query.timeTo || undefined,
    type: req.query.type || undefined,
    status: req.query.status || undefined,
    userId: admin ? (req.query.userId || undefined) : req.user.id,
  });
  const summary = {
    total: items.length,
    sales: items.filter((e) => e.category === 'SALES' && e.type === 'SALE_INVOICE').length,
    payments: items.filter((e) => e.type === 'PAYMENT').length,
    returns: items.filter((e) => e.type === 'RETURN').length,
    stock: items.filter((e) => e.category === 'STOCK').length,
    purchases: items.filter((e) => e.category === 'PURCHASES').length,
    sessions: items.filter((e) => e.category === 'SESSION').length,
  };
  return res.json({
    scope: admin ? 'GLOBAL' : 'PERSONAL',
    date: dateParam,
    summary,
    actors: admin ? state.users.map((u) => ({ id: u.id, fullName: u.fullName, role: u.role })) : [{ id: req.user.id, fullName: req.user.fullName, role: req.user.role }],
    ...paginate(items, req.query.page, req.query.pageSize || req.query.size || 50),
  });
});

api.get('/dashboard', (req, res) => {
  if (!isAdminUser(req.user) && req.query.agentId && String(req.query.agentId) !== String(req.user.id)) {
    return denyForbidden(req, res, "Accès interdit au dashboard d'un autre agent.", 'DASHBOARD', String(req.query.agentId));
  }
  return res.json(buildDashboardData(req.user, req.query.period));
});
api.get('/dashboard/statistics', (req, res) => res.json(buildDashboardData(req.user, req.query.period).statistics));
api.get('/dashboard/activities', (req, res) => res.json(buildDashboardData(req.user, req.query.period)));
api.get('/dashboard/aggregate', (req, res) => {
  if (!isAdminUser(req.user) && req.query.agentId && String(req.query.agentId) !== String(req.user.id)) {
    return denyForbidden(req, res, "Accès interdit aux indicateurs d'un autre agent.", 'DASHBOARD', String(req.query.agentId));
  }
  const admin = isAdminUser(req.user);
  const period = req.query.period || 'month';
  const bounds = periodBounds(period);
  const dashboard = buildDashboardData(req.user, period);
  const scopedSales = filterInvoices({
    type: 'VENTE',
    dateFrom: bounds.from,
    dateTo: bounds.to,
    agentId: admin ? undefined : req.user.id,
  });
  const salesByDate = new Map();
  for (const inv of scopedSales) {
    const key = inv.dateEmission || nowIso().slice(0, 10);
    salesByDate.set(key, Math.round(((salesByDate.get(key) || 0) + Number(inv.netAEncaisser ?? inv.montantTTC ?? 0)) * 1000) / 1000);
  }
  const chartDays = Math.min(bounds.days, 14);
  const revenueChart = Array.from({ length: chartDays }, (_, i) => {
    const d = new Date(Date.now() - (chartDays - 1 - i) * 86400000).toISOString().slice(0, 10);
    return { date: d, value: salesByDate.get(d) || 0 };
  });

  const soldMap = new Map();
  for (const inv of scopedSales) {
    for (const l of inv.lignes || []) {
      const prev = soldMap.get(l.produitId) || { productId: l.produitId, productName: l.nomProduit, label: l.nomProduit, salesCount: 0, totalRevenue: 0 };
      prev.salesCount += Number(l.quantite || 0);
      prev.totalRevenue = Math.round((prev.totalRevenue + Number(l.totalTTC ?? l.sousTotal ?? 0)) * 1000) / 1000;
      soldMap.set(l.produitId, prev);
    }
  }
  const topSellingProducts = [...soldMap.values()].sort((a, b) => b.totalRevenue - a.totalRevenue).slice(0, 5);

  const stockAlerts = state.products
    .filter((p) => p.statut === 'LOW_STOCK' || p.statut === 'OUT_OF_STOCK' || p.stockTotal <= 10)
    .map((p) => ({
      productId: p.id,
      productName: p.nom,
      sku: p.sku,
      currentStock: p.stockTotal,
      alertThreshold: 12,
      status: p.stockTotal <= 4 ? 'critical' : 'warning',
      locationCode: Object.keys(Object.values(p.stock || {})[0]?.quantitesParLocalisation || {})[0] || 'MAG-01',
    }));

  res.json({
    scope: dashboard.scope,
    period: dashboard.period,
    dashboard,
    topSellingProducts,
    stockAlerts,
    revenueChart,
    totalProducts: state.products.length,
    totalStockValue: admin ? dashboard.statistics.totalStockValue : undefined,
  });
});
api.get('/dashboard/product-profitability', (_req, res) => res.json([]));
api.get('/dashboard/dead-stock', (_req, res) => res.json([]));
api.get('/dashboard/rotation-stock', (_req, res) => res.json([]));
api.get('/dashboard/abc-analysis', (_req, res) => res.json({ items: [], summary: {} }));
api.get('/dashboard/product-health', (req, res) => res.json(paginate([], req.query.page, req.query.pageSize)));
api.get('/dashboard/recommendations', (_req, res) => res.json({ recommendations: [] }));

// Reports preview & exports (PDF 1.4 / UTF-8 CSV / honest 501 for XLSX) — scoped by role
api.get('/reports/preview', (req, res) => {
  if (!isAdminUser(req.user) && req.query.agentId && String(req.query.agentId) !== String(req.user.id)) {
    return denyForbidden(req, res, "Impossible d'afficher les rapports d'un autre agent.", 'REPORT', String(req.query.agentId));
  }
  return res.json(buildReportPreviewPayload(req.query, req.user));
});

function sendReportExport(res, formatRaw, filenameBase, pdfSpec, csvSpec) {
  const fmt = String(formatRaw || 'PDF').toUpperCase();
  if (fmt === 'XLSX' || fmt === 'EXCEL') {
    return res.status(501).json({
      error: 'XLSX export not available in preview backend',
      message: "L'export XLSX binaire n'est pas disponible sur le serveur de prévisualisation Node.js. Utilisez PDF ou CSV (UTF-8).",
      code: 'PREVIEW_UNSUPPORTED',
      previewUnsupported: true,
    });
  }
  if (fmt === 'CSV') {
    const csvBuf = renderCsv(csvSpec.headers, csvSpec.rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.csv"`);
    return res.send(csvBuf);
  }
  const pdfBuf = renderCorporatePdf({ company: state.company, ...pdfSpec });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.pdf"`);
  return res.send(pdfBuf);
}

api.post('/export/factures', (req, res) => {
  const b = req.body || {};
  if (!isAdminUser(req.user) && b.agentId && String(b.agentId) !== String(req.user.id)) {
    return denyForbidden(req, res, "Export refusé : périmètre d'un autre agent.", 'REPORT_EXPORT', 'factures');
  }
  const payload = buildReportPreviewPayload({
    salesDateFrom: b.dateDebut,
    salesDateTo: b.dateFin,
    salesStatus: b.statut,
    agentId: isAdminUser(req.user) ? b.agentId : req.user.id,
  }, req.user).sales;
  return sendReportExport(res, req.query.format, 'rapport-ventes', {
    title: 'RAPPORT DES VENTES',
    subtitle: `Periode: ${b.dateDebut || 'Toutes'} -> ${b.dateFin || 'Toutes'} | Statut: ${b.statut || 'Tous'}`,
    reference: `RPT-VEN-${nowIso().slice(0, 10).replace(/-/g, '')}`,
    kpis: [
      { label: 'FACTURES', value: String(payload.totalInvoices) },
      { label: 'CA TTC', value: fmtTnd(payload.totalRevenue) },
      { label: 'ENCAISSE', value: fmtTnd(payload.totalCollected) },
      { label: 'RESTE A PAYER', value: fmtTnd(payload.remainingToCollect) },
    ],
    tables: [{
      title: 'Detail des factures de vente',
      headers: ['Reference', 'Date', 'Client', 'Statut', 'TTC', 'Encaisse', 'Reste'],
      colWidths: [1.3, 1.0, 2.0, 1.3, 1.0, 1.0, 1.0],
      rows: payload.rows.map((r) => [r.reference, r.date, r.partner, r.status, fmtNum(r.totalTtc, 3), fmtNum(r.paid, 3), fmtNum(r.remaining, 3)]),
    }],
    totals: [
      { label: 'Total CA TTC', value: fmtTnd(payload.totalRevenue), bold: true },
      { label: 'Total Encaisse', value: fmtTnd(payload.totalCollected) },
      { label: 'Retours / Avoirs', value: fmtTnd(payload.returnsAmount) },
      { label: 'Reste a encaisser', value: fmtTnd(payload.remainingToCollect), bold: true },
    ],
  }, {
    headers: ['Reference', 'Date', 'Client', 'Statut', 'Total TTC (TND)', 'Encaisse (TND)', 'Reste (TND)'],
    rows: payload.rows.map((r) => [r.reference, r.date, r.partner, r.status, fmtNum(r.totalTtc, 3), fmtNum(r.paid, 3), fmtNum(r.remaining, 3)]),
  });
});

api.post('/export/finance', (req, res) => {
  const b = req.body || {};
  if (!isAdminUser(req.user) && b.agentId && String(b.agentId) !== String(req.user.id)) {
    return denyForbidden(req, res, "Export financier refusé : périmètre d'un autre agent.", 'REPORT_EXPORT', 'finance');
  }
  const payload = buildReportPreviewPayload({ salesDateFrom: b.dateDebut, salesDateTo: b.dateFin, agentId: isAdminUser(req.user) ? b.agentId : req.user.id }, req.user).finance;
  return sendReportExport(res, req.query.format, 'rapport-finance', {
    title: 'RAPPORT FINANCIER',
    subtitle: `Encaissements, paiements et restes a payer (${b.dateDebut || 'Toutes'} -> ${b.dateFin || 'Toutes'})`,
    reference: `RPT-FIN-${nowIso().slice(0, 10).replace(/-/g, '')}`,
    kpis: [
      { label: 'FACTURE TTC', value: fmtTnd(payload.totalInvoiced) },
      { label: 'ENCAISSE', value: fmtTnd(payload.totalCollected) },
      { label: 'RESTE A PAYER', value: fmtTnd(payload.remainingToCollect) },
      { label: 'TAUX PAIEMENT', value: `${payload.paymentRatePercent}%` },
    ],
    tables: [{
      title: 'Journal des paiements',
      headers: ['Paiement', 'Facture', 'Date', 'Mode', 'Montant TND', 'Reste TND'],
      colWidths: [1.1, 1.3, 1.0, 1.4, 1.1, 1.1],
      rows: payload.rows.map((r) => [r.reference, r.invoice, r.date, r.method, fmtNum(r.amount, 3), fmtNum(r.remaining, 3)]),
    }],
    totals: [
      { label: 'Total Encaisse', value: fmtTnd(payload.totalCollected), bold: true },
      { label: 'Retours / Avoirs', value: fmtTnd(payload.returnsAmount) },
      { label: 'Solde restant', value: fmtTnd(payload.remainingToCollect), bold: true },
    ],
  }, {
    headers: ['Reference Paiement', 'Facture', 'Date', 'Mode', 'Montant (TND)', 'Reste (TND)'],
    rows: payload.rows.map((r) => [r.reference, r.invoice, r.date, r.method, fmtNum(r.amount, 3), fmtNum(r.remaining, 3)]),
  });
});

api.post('/export/purchases', (req, res) => {
  const b = req.body || {};
  const payload = buildReportPreviewPayload({ salesDateFrom: b.dateDebut, salesDateTo: b.dateFin }).purchases;
  return sendReportExport(res, req.query.format, 'rapport-achats', {
    title: 'RAPPORT DES ACHATS',
    subtitle: 'Commandes fournisseurs et receptions',
    reference: `RPT-ACH-${nowIso().slice(0, 10).replace(/-/g, '')}`,
    kpis: [
      { label: 'COMMANDES', value: String(payload.totalOrders) },
      { label: 'TOTAL ACHATS TTC', value: fmtTnd(payload.totalPurchases) },
      { label: 'FOURNISSEURS', value: String(payload.suppliersCount) },
    ],
    tables: [{
      title: 'Detail des achats',
      headers: ['Reference', 'Date', 'Fournisseur', 'Statut', 'Total TTC TND'],
      colWidths: [1.3, 1.0, 2.2, 1.1, 1.2],
      rows: payload.rows.map((r) => [r.reference, r.date, r.supplier, r.status, fmtNum(r.totalTtc, 3)]),
    }],
    totals: [{ label: 'Total Achats TTC', value: fmtTnd(payload.totalPurchases), bold: true }],
  }, {
    headers: ['Reference', 'Date', 'Fournisseur', 'Statut', 'Total TTC (TND)'],
    rows: payload.rows.map((r) => [r.reference, r.date, r.supplier, r.status, fmtNum(r.totalTtc, 3)]),
  });
});

api.post('/export/produits', (req, res) => {
  const b = req.body || {};
  const payload = buildReportPreviewPayload({ productsActiveOnly: b.actif, productsStockMin: b.stockMin }).products;
  return sendReportExport(res, req.query.format, 'rapport-stock', {
    title: 'ETAT DU STOCK',
    subtitle: `Actifs uniquement: ${b.actif ? 'Oui' : 'Non'} | Stock min: ${b.stockMin ?? 'Tous'}`,
    reference: `RPT-STK-${nowIso().slice(0, 10).replace(/-/g, '')}`,
    kpis: [
      { label: 'PRODUITS', value: String(payload.totalProducts) },
      { label: 'VALEUR ACHAT', value: fmtTnd(payload.totalStockValue) },
      { label: 'ALERTE FAIBLE', value: String(payload.lowStockCount) },
      { label: 'RUPTURES', value: String(payload.outOfStockCount) },
    ],
    tables: [{
      title: 'Inventaire valorise',
      headers: ['SKU', 'Designation', 'Categorie', 'Qte', 'Unite', 'Statut', 'Valeur TND'],
      colWidths: [0.9, 2.2, 1.4, 0.7, 0.8, 1.1, 1.1],
      rows: payload.rows.map((r) => [r.sku, r.name, r.category, String(r.stock), r.unit, r.status, fmtNum(r.valuation, 3)]),
    }],
    totals: [
      { label: 'Valorisation achat', value: fmtTnd(payload.totalStockValue), bold: true },
      { label: 'Valorisation vente', value: fmtTnd(payload.totalCommercialValue) },
    ],
  }, {
    headers: ['SKU', 'Designation', 'Categorie', 'Stock', 'Unite', 'Statut', 'Valeur (TND)'],
    rows: payload.rows.map((r) => [r.sku, r.name, r.category, String(r.stock), r.unit, r.status, fmtNum(r.valuation, 3)]),
  });
});

api.post('/export/inventory', (_req, res) => {
  const payload = buildReportPreviewPayload().inventory;
  return sendReportExport(res, _req.query.format, 'rapport-inventaires', {
    title: 'RAPPORT DES INVENTAIRES',
    subtitle: 'Comptages, ecarts et regularisations',
    reference: `RPT-INV-${nowIso().slice(0, 10).replace(/-/g, '')}`,
    kpis: [
      { label: 'SESSIONS', value: String(payload.totalSessions) },
      { label: 'EN COURS', value: String(payload.inProgress) },
      { label: 'ECARTS DETECTES', value: String(payload.varianceCount) },
    ],
    tables: [{
      title: 'Sessions d inventaire',
      headers: ['Code', 'Emplacement', 'Statut', 'Comptes', 'Ecarts', 'Date'],
      colWidths: [1.2, 2.0, 1.2, 1.0, 0.8, 1.0],
      rows: payload.rows.map((r) => [r.code, r.location, r.status, r.counted, String(r.variances), r.date]),
    }],
  }, {
    headers: ['Code', 'Emplacement', 'Statut', 'Comptes', 'Ecarts', 'Date'],
    rows: payload.rows.map((r) => [r.code, r.location, r.status, r.counted, String(r.variances), r.date]),
  });
});

api.post('/export/sessions', (req, res) => {
  const payload = buildReportPreviewPayload({}, req.user).sessions;
  return sendReportExport(res, req.query.format, 'rapport-sessions', {
    title: 'RAPPORT DES SESSIONS AGENTS',
    subtitle: 'Activite des agents, ouvertures et clotures',
    reference: `RPT-SES-${nowIso().slice(0, 10).replace(/-/g, '')}`,
    notice: 'Les sessions historiques sans detail de paiement affichent N/D (aucun montant invente).',
    kpis: [
      { label: 'TOTAL SESSIONS', value: String(payload.total) },
      { label: 'OUVERTES', value: String(payload.open) },
      { label: 'CLOTUREES', value: String(payload.closed) },
      { label: 'ENCAISSE', value: fmtTnd(payload.totalRevenue) },
    ],
    tables: [{
      title: 'Liste des sessions',
      headers: ['Reference', 'Agent', 'Date', 'Statut', 'Factures', 'Encaisse TND'],
      colWidths: [1.2, 1.5, 1.0, 1.0, 0.9, 1.2],
      rows: payload.rows.map((r) => [r.id, r.agent, r.date, r.status, String(r.invoices), r.legacy ? 'N/D (legacy)' : fmtNum(r.collected, 3)]),
    }],
  }, {
    headers: ['Session ID', 'Agent', 'Date', 'Statut', 'Factures', 'Encaisse (TND)', 'Legacy'],
    rows: payload.rows.map((r) => [r.id, r.agent, r.date, r.status, String(r.invoices), r.legacy ? '' : fmtNum(r.collected, 3), r.legacy ? 'OUI' : 'NON']),
  });
});

api.post('/export/audits', (req, res) => {
  const b = req.body || {};
  const payload = buildReportPreviewPayload({ auditDateFrom: b.dateDebut, auditDateTo: b.dateFin, auditAction: b.action }).audit;
  return sendReportExport(res, req.query.format, 'rapport-audit', {
    title: 'JOURNAL D AUDIT',
    subtitle: `Periode: ${b.dateDebut || 'Toutes'} -> ${b.dateFin || 'Toutes'} | Filtre action: ${b.action || 'Toutes'}`,
    reference: `RPT-AUD-${nowIso().slice(0, 10).replace(/-/g, '')}`,
    kpis: [{ label: 'EVENEMENTS', value: String(payload.totalEvents) }],
    tables: [{
      title: 'Evenements enregistres',
      headers: ['Date', 'Action', 'Entite', 'Utilisateur', 'Details'],
      colWidths: [1.3, 1.5, 1.1, 1.1, 2.4],
      rows: payload.rows.map((r) => [r.date, r.action, r.entity, r.user, r.details]),
    }],
  }, {
    headers: ['Date', 'Action', 'Entite', 'Utilisateur', 'Details'],
    rows: payload.rows.map((r) => [r.date, r.action, r.entity, r.user, r.details]),
  });
});

// Individual Invoice Receipt PDF / Thermal PDF
api.post('/export/factures/:id/receipt', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Vous ne pouvez télécharger que vos propres reçus.", 'FACTURE', inv.id);
  }
  const pdf = renderCorporatePdf({
    company: state.company,
    title: inv.type === 'ACHAT' ? 'FACTURE D ACHAT' : 'FACTURE / RECU',
    reference: inv.numeroFacture || inv.id,
    subtitle: `Langue demandee: ${(req.body?.language || 'fr').toUpperCase()} | Origine: ${inv.origin || 'N/D'}`,
    meta: [
      { label: 'Client / Tiers', value: inv.acheteur?.nom || inv.fournisseur || 'Passager' },
      { label: 'Date emission', value: inv.dateEmission || '-' },
      { label: 'Statut', value: inv.statut || '-' },
      { label: 'Mode paiement', value: inv.modePaiement || '-' },
      { label: 'Agent', value: inv.agentName || '-' },
      { label: 'Session liee', value: inv.sessionId || 'Hors session' },
    ],
    tables: [{
      title: 'Lignes de facturation',
      headers: ['Designation', 'Qte', 'Unite', 'PU TTC', 'Total TTC'],
      colWidths: [3.0, 0.7, 0.9, 1.1, 1.2],
      rows: (inv.lignes || []).map((l) => [
        l.designation || l.nomProduit || l.produitId,
        String(l.quantite),
        l.unite || '-',
        fmtNum(l.prixUnitaire, 3),
        fmtNum(l.totalTTC ?? l.sousTotal, 3),
      ]),
    }],
    totals: [
      { label: 'Total HT', value: fmtTnd(inv.montantHT) },
      { label: 'TVA', value: fmtTnd(inv.tva) },
      { label: 'Remise globale', value: fmtTnd(inv.remiseGlobale) },
      { label: 'Net a encaisser TTC', value: fmtTnd(inv.netAEncaisser ?? inv.montantTTC), bold: true },
      { label: 'Montant paye', value: fmtTnd(inv.montantPaye) },
      { label: 'Reste a payer', value: fmtTnd(inv.resteAPayer), bold: true },
    ],
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="recu-${inv.numeroFacture || inv.id}.pdf"`);
  return res.send(pdf);
});

api.post('/export/factures/:id/receipt/thermal.pdf', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Vous ne pouvez imprimer que vos propres tickets.", 'FACTURE', inv.id);
  }
  const widthMm = Number(req.body?.paperWidthMm) === 58 ? 58 : 80;
  const pdf = renderThermalPdf(inv, state.company, widthMm);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="ticket-${inv.numeroFacture || inv.id}-${widthMm}mm.pdf"`);
  return res.send(pdf);
});

api.post('/export/factures/:id/receipt/thermal.escpos', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Vous ne pouvez imprimer que vos propres tickets.", 'FACTURE', inv.id);
  }
  return res.status(501).json({
    error: 'ESC/POS raw export not available in preview backend',
    message: "Le flux brut ESC/POS nécessite le backend Java ou l'application Desktop Electron.",
    code: 'PREVIEW_UNSUPPORTED',
    previewUnsupported: true,
  });
});

// Session closing report export (strictly bound to :id)
api.post('/export/sessions/:id/report', (req, res) => {
  const detail = buildSessionDetail(req.params.id);
  if (!detail) return res.status(404).json({ message: 'Session not found' });
  if (!isAdminUser(req.user) && detail.session.agentId !== req.user.id) {
    return denyForbidden(req, res, "Accès interdit au rapport d'une autre session.", 'SESSION', req.params.id);
  }
  const s = detail.session;
  const invRows = (detail.invoices?.content || []).map((i) => [
    i.numeroFacture || i.id,
    String(i.dateEmission || i.dateCreation || '').slice(0, 10),
    i.statut || '-',
    fmtNum(i.netAEncaisser ?? i.montantTTC, 3),
    fmtNum(i.montantPaye, 3),
    fmtNum(i.resteAPayer, 3),
  ]);
  const notice = s.legacySnapshot
    ? 'ATTENTION : Session historique incomplete. Les montants et paiements absents ne sont pas estimes.'
    : undefined;
  return sendReportExport(res, req.query.format, `rapport-session-${s.id}`, {
    title: 'RAPPORT DE SESSION',
    reference: s.id,
    subtitle: `Agent: ${s.agentName || s.agentId} | Date: ${s.sessionDate || '-'}`,
    notice,
    meta: [
      { label: 'Agent', value: s.agentName || s.agentId || '-' },
      { label: 'Statut', value: s.status || '-' },
      { label: 'Ouverture', value: s.openedAt ? s.openedAt.slice(0, 16).replace('T', ' ') : '-' },
      { label: 'Cloture', value: s.closedAt ? s.closedAt.slice(0, 16).replace('T', ' ') : 'En cours' },
      { label: 'Fond de caisse', value: s.openingCash != null ? fmtTnd(s.openingCash) : 'N/D' },
      { label: 'Note', value: s.closeNote || '-' },
    ],
    kpis: s.legacySnapshot
      ? [{ label: 'STATUT DONNEES', value: 'HISTORIQUE PARTIEL' }]
      : [
          { label: 'FACTURES', value: String(invRows.length) },
          { label: 'TOTAL VENDU', value: fmtTnd(detail.totalSold) },
          { label: 'ENCAISSE', value: fmtTnd(detail.totalCollected) },
          { label: 'RESTE A PAYER', value: fmtTnd(detail.remainingToCollect) },
        ],
    tables: invRows.length ? [{
      title: 'Factures strictement liees a cette session',
      headers: ['Reference', 'Date', 'Statut', 'TTC', 'Encaisse', 'Reste'],
      colWidths: [1.4, 1.0, 1.4, 1.0, 1.0, 1.0],
      rows: invRows,
    }] : [],
  }, {
    headers: ['Session ID', 'Agent', 'Facture', 'Date', 'Statut', 'TTC (TND)', 'Encaisse (TND)', 'Reste (TND)'],
    rows: invRows.length
      ? invRows.map((r) => [s.id, s.agentName || s.agentId, ...r])
      : [[s.id, s.agentName || s.agentId, '', s.sessionDate || '', s.legacySnapshot ? 'LEGACY_PARTIAL' : 'AUCUNE_FACTURE', '', '', '']],
  });
});

// Categories
api.get('/categories/all', (_req, res) => res.json(state.categories));
api.get('/categories', (req, res) => {
  const list = state.categories.filter((c) => matchesSearch(c, req.query.q || req.query.search));
  res.json(paginate(list, req.query.page, req.query.pageSize || req.query.size));
});
api.get('/categories/:id', (req, res) => {
  const cat = state.categories.find((c) => c.id === req.params.id);
  return cat ? res.json(cat) : res.status(404).json({ message: 'Category not found' });
});
api.post('/categories', (req, res) => {
  const cat = {
    id: uid('cat'), nom: req.body?.nom || req.body?.name || 'Nouvelle catégorie',
    description: req.body?.description || '', icon: req.body?.icon || 'tag',
    nombreProduits: 0, valeurStockTotal: 0, valeurCommercialeTotal: 0,
    dateCreation: nowIso(), dateModification: nowIso(),
  };
  state.categories.push(cat);
  res.status(201).json(cat);
});
api.put('/categories/:id', (req, res) => {
  const idx = state.categories.findIndex((c) => c.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Category not found' });
  state.categories[idx] = { ...state.categories[idx], ...req.body, nom: req.body?.nom || req.body?.name || state.categories[idx].nom, dateModification: nowIso() };
  res.json(state.categories[idx]);
});
api.delete('/categories/:id', (req, res) => {
  state.categories = state.categories.filter((c) => c.id !== req.params.id);
  res.status(204).end();
});
api.patch('/categories/:id/produits', (_req, res) => res.status(204).end());

// Products
api.get('/produits/tax-definitions', (_req, res) => res.json(PREVIEW_TAX_DEFINITIONS));
api.get('/produits/check-sku', (req, res) => {
  const sku = String(req.query.sku || '').trim().toLowerCase();
  res.json({ exists: state.products.some((p) => p.sku.toLowerCase() === sku) });
});
api.get('/produits/search', (req, res) => {
  const list = state.products.filter((p) => matchesSearch(p, req.query.q || req.query.search || ''));
  res.json(paginate(list, req.query.page, req.query.pageSize || req.query.size));
});
api.get('/produits/stock-movements/recent', (req, res) => res.json(paginate(state.movements, req.query.page, req.query.size || req.query.pageSize)));
api.get('/produits', (req, res) => {
  let list = state.products.slice();
  if (req.query.search || req.query.q) list = list.filter((p) => matchesSearch(p, req.query.search || req.query.q));
  if (req.query.categoryId || req.query.categorieId) {
    const cid = req.query.categoryId || req.query.categorieId;
    list = list.filter((p) => p.categorieId === cid);
  }
  res.json(paginate(list, req.query.page, req.query.pageSize || req.query.size));
});
api.get('/produits/:id/stock-movements', (req, res) => {
  res.json(paginate(state.movements.filter((m) => m.productId === req.params.id), req.query.page, req.query.size || req.query.pageSize));
});
api.get('/produits/:id/unit-hierarchy', (req, res) => {
  const p = state.products.find((x) => x.id === req.params.id);
  return p ? res.json(p.unitHierarchy) : res.status(404).json({ message: 'Product not found' });
});
api.get('/produits/:id/stock-availability', (req, res) => {
  const p = state.products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  const baseUnit = p.unitHierarchy?.baseUnit || 'PIECE';
  res.json({
    produitId: p.id, baseUnit, baseUnitLabel: p.unitHierarchy?.baseUnitLabel || 'Pièce',
    quantityInBase: p.stockTotal, localisation: 'MAG-01',
    views: [{ unit: baseUnit, label: p.unitHierarchy?.baseUnitLabel || 'Pièce', quantity: p.stockTotal, factorToBase: 1 }],
    displaySummary: `${p.stockTotal} ${baseUnit}`,
  });
});
api.get('/produits/:id/invoice-context', (req, res) => {
  const p = state.products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  res.json({
    product: p, defaultLocation: 'MAG-01',
    availableLocations: [{ code: 'MAG-01', label: 'Magasin Principal', unit: p.unitHierarchy?.baseUnit || 'PIECE', quantity: p.stockTotal }],
  });
});
api.get('/produits/:id', (req, res) => {
  const p = state.products.find((x) => x.id === req.params.id);
  return p ? res.json(p) : res.status(404).json({ message: 'Product not found' });
});
api.post('/produits', (req, res) => {
  const b = req.body || {};
  const cat = state.categories.find((c) => c.id === b.categorieId);
  const prod = {
    id: uid('prod'), sku: b.sku || uid('SKU').toUpperCase(), nom: b.nom || 'Nouveau produit',
    description: b.description || '', categorie: cat?.nom || 'Général',
    categorieId: b.categorieId || state.categories[0]?.id || '', prixVente: Number(b.prix?.prixVente || 0),
    stockTotal: 0, valeurStock: 0, valeurCommerciale: 0, statut: 'OUT_OF_STOCK', actif: true,
    codeBarres: b.codeBarres || '', taxCode: b.taxCode || 'TVA19',
    pricing: {
      prixAchat: Number(b.prix?.prixAchat || 0), prixAchatHt: Number(b.prix?.prixAchat || 0),
      prixVente: Number(b.prix?.prixVente || 0), prixVenteTaxe: Number(b.prix?.prixVente || 0),
      tvaApplicable: b.prix?.tvaApplicable ?? true, tauxTva: Number(b.prix?.tauxTva ?? 19),
      devise: b.prix?.devise || state.company.currency, dateLastUpdate: nowIso(), pricingSchemaVersion: 1,
    },
    stock: {},
    unitHierarchy: {
      baseUnit: 'PIECE', baseUnitLabel: 'Pièce', rules: [], availableUnits: ['PIECE'],
      salePrices: { PIECE: Number(b.prix?.prixVente || 0) }, purchasePrices: { PIECE: Number(b.prix?.prixAchat || 0) },
      unitPricingSchemaVersion: 1, currencyCode: state.company.currency, salesAllowedUnits: ['PIECE'], defaultSaleUnit: 'PIECE',
    },
    enterprise: {
      brandId: null, brandName: null, brandCode: null, sectors: [],
      references: [], referenceCount: 0, primaryReference: null,
      technicalAttributes: [], attributeMap: {}, attributeCount: 0,
      compatibilities: [], compatibilityCount: 0,
    },
  };
  state.products.unshift(prod);
  res.status(201).json(prod);
});
api.put('/produits/:id', (req, res) => {
  const idx = state.products.findIndex((x) => x.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Product not found' });
  state.products[idx] = { ...state.products[idx], ...req.body };
  res.json(state.products[idx]);
});
api.delete('/produits/:id', (req, res) => {
  state.products = state.products.filter((x) => x.id !== req.params.id);
  res.status(204).end();
});

// Stock & Locations
for (const prefix of ['/admin/stock/locations', '/agent/stock/locations']) {
  api.get(`${prefix}/tree`, (_req, res) => res.json(state.locations));
  api.get(`${prefix}/policy`, (_req, res) => res.json(PREVIEW_LOCATION_POLICY));
  api.get(`${prefix}/default`, (_req, res) => res.json({ locationId: 'loc-store-1', locationCode: 'MAG-01', code: 'MAG-01', label: 'Magasin Principal', type: 'STORE', kind: 'ROOT' }));
  api.get(`${prefix}/active`, (_req, res) => res.json(flattenLocations().filter((l) => l.active)));
  api.get(`${prefix}/:code/products`, (req, res) => {
    const items = state.products.map((p) => ({
      productId: p.id, productName: p.nom, sku: p.sku, unit: p.unitHierarchy?.baseUnit || 'PIECE',
      quantity: Object.values(p.stock || {})[0]?.quantitesParLocalisation?.[req.params.code] ?? 0,
      locationCode: req.params.code,
    })).filter((x) => x.quantity > 0);
    res.json(paginate(items, req.query.page, req.query.size || req.query.pageSize));
  });
  api.get(`${prefix}/:code/movements`, (req, res) => {
    res.json(paginate(state.movements.filter((m) => m.locationCode === req.params.code), req.query.page, req.query.size || req.query.pageSize));
  });
}
api.post('/admin/stock/locations', (req, res) => {
  const newLoc = {
    id: uid('loc'), code: uid('LOC').toUpperCase(), label: req.body?.label || 'Nouvel emplacement',
    type: 'STORE', kind: req.body?.kind || 'DEPARTMENT', active: true, configured: true,
    displayOrder: flattenLocations().length + 1, parentCode: req.body?.parentCode || null, children: [],
  };
  state.locations.push(newLoc);
  res.status(201).json(newLoc);
});
api.get('/sales/stock-location', (_req, res) => res.json({ locationId: 'loc-store-1', locationCode: 'MAG-01', label: 'Magasin Principal' }));

api.get('/stock/balances/summary', (_req, res) => {
  const totalQuantity = state.products.reduce((s, p) => s + Number(p.stockTotal || 0), 0);
  const totalValuationPurchase = Math.round(state.products.reduce((s, p) => s + Number(p.valeurStock || 0), 0) * 1000) / 1000;
  const totalValuationSale = Math.round(state.products.reduce((s, p) => s + Number(p.valeurCommerciale || 0), 0) * 1000) / 1000;
  const locs = flattenLocations();
  res.json({
    totalQuantity,
    totalProducts: state.products.length,
    locationsCount: locs.length,
    totalLocations: locs.length,
    totalBalances: state.products.length,
    lowStockCount: state.products.filter((p) => p.statut === 'LOW_STOCK').length,
    outOfStockCount: state.products.filter((p) => p.stockTotal <= 0).length,
    totalValuationPurchase,
    totalValuationSale,
    currency: state.company.currency || 'TND',
    totalMovements: state.movements.length,
    adjustmentsCount: state.movements.filter((m) => m.type === 'ADJUSTMENT').length,
    recentMovements: state.movements.slice(0, 8),
  });
});

api.get('/stock/balances/per-location', (_req, res) => {
  const locs = flattenLocations();
  res.json(locs.map((l) => {
    let totalQuantity = 0;
    let productCount = 0;
    for (const p of state.products) {
      const qMap = Object.values(p.stock || {})[0]?.quantitesParLocalisation || {};
      const q = Number(qMap[l.code] || 0);
      if (q > 0) { totalQuantity += q; productCount++; }
    }
    const lastMov = state.movements.find((m) => m.locationCode === l.code);
    return {
      locationCode: l.code,
      label: l.label,
      type: l.type,
      configured: l.configured,
      totalQuantity,
      productCount,
      lastMovement: lastMov?.createdAt || lastMov?.timestamp || null,
    };
  }));
});

api.get('/stock/balances/product/:productId', (req, res) => {
  const p = state.products.find((x) => x.id === req.params.productId);
  if (!p) return res.json([]);
  const qMap = Object.values(p.stock || {})[0]?.quantitesParLocalisation || {};
  res.json(Object.entries(qMap).map(([code, qty]) => ({
    id: `${p.id}-${code}`, productId: p.id, locationCode: code,
    baseUnit: p.unitHierarchy?.baseUnit || 'PIECE', currentQuantity: Number(qty),
    lastMovementTimestamp: nowIso(),
  })));
});

api.get('/stock/audit/movements', (req, res) => res.json(paginate(state.movements, req.query.page, req.query.pageSize || req.query.size)));
for (const op of ['entry', 'exit', 'adjustment', 'initialize']) {
  api.post(`/stock/${op}`, (req, res) => {
    const qty = Number(req.body?.quantiteDelta || req.body?.quantity || 0);
    const typeMap = { entry: 'ENTREE', exit: 'SORTIE', adjustment: 'ADJUSTMENT', initialize: 'INITIALIZATION' };
    const prod = state.products.find((p) => p.id === (req.body?.produitId || req.body?.productId));
    const mov = {
      id: uid('mov'),
      productId: prod?.id || req.body?.produitId || 'prod-1',
      productName: prod?.nom || 'Produit',
      sku: prod?.sku || '',
      type: typeMap[op] || op.toUpperCase(),
      quantityDelta: qty, quantite: qty,
      unit: req.body?.unite || req.body?.unit || 'PIECE',
      unite: req.body?.unite || req.body?.unit || 'PIECE',
      previousBalance: prod?.stockTotal ?? 0,
      newBalance: Math.max(0, (prod?.stockTotal ?? 0) + qty),
      locationCode: req.body?.localisation || req.body?.locationCode || 'MAG-01',
      timestamp: nowIso(), createdAt: nowIso(),
      user: 'Admin Demo', performedBy: 'Admin Demo',
    };
    state.movements.unshift(mov);
    res.json({ success: true, previewMode: true, movement: mov });
  });
}

// Customers & Suppliers
function normalizeCustomerRecord(c) {
  return {
    ...c,
    code: c.code || c.matriculeFiscal || '',
    fullName: c.fullName || c.nom || '',
    nom: c.nom || c.fullName || '',
    phone: c.phone ?? c.telephone ?? '',
    telephone: c.telephone ?? c.phone ?? '',
    active: c.active !== false,
  };
}

function buildCustomerInsights(customer) {
  const invs = state.invoices.filter(
    (i) => i.type === 'VENTE' && String(i.acheteur?.customerId ?? '') === String(customer.id)
  );
  const totalInvoices = invs.length;
  const totalRevenue = Math.round(invs.reduce((s, i) => s + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0) * 1000) / 1000;
  const averageBasket = totalInvoices > 0 ? Math.round((totalRevenue / totalInvoices) * 1000) / 1000 : 0;
  const dates = invs.map((i) => i.dateEmission || i.dateCreation).filter(Boolean).sort();
  const prodMap = new Map();
  for (const inv of invs) {
    for (const l of inv.lignes || []) {
      const name = l.designation || l.nomProduit || l.produitId || 'Produit';
      const prev = prodMap.get(name) || { productName: name, count: 0, totalAmount: 0 };
      prev.count += Number(l.quantite || 0);
      prev.totalAmount = Math.round((prev.totalAmount + Number(l.totalTTC ?? l.sousTotal ?? 0)) * 1000) / 1000;
      prodMap.set(name, prev);
    }
  }
  const topProducts = [...prodMap.values()].sort((a, b) => b.totalAmount - a.totalAmount).slice(0, 5);
  const daysSinceLast = dates.length
    ? Math.max(0, Math.floor((Date.now() - new Date(dates[dates.length - 1]).getTime()) / 86400000))
    : 0;
  const daysSinceFirst = dates.length
    ? Math.max(0, Math.floor((Date.now() - new Date(dates[0]).getTime()) / 86400000))
    : 0;
  const computedLabel = totalInvoices === 0 ? 'UNKNOWN' : totalRevenue >= 500 ? 'VIP' : totalInvoices >= 2 ? 'LOYAL' : 'ACTIVE';
  return {
    customerId: customer.id,
    customerName: customer.fullName || customer.nom,
    segment: customer.segment || null,
    loyaltyLevel: customer.loyaltyLevel || null,
    totalInvoices,
    totalRevenue,
    averageBasket,
    firstPurchaseDate: dates[0] || null,
    lastPurchaseDate: dates[dates.length - 1] || null,
    purchaseFrequencyPerMonth: totalInvoices > 0 ? Math.round(totalInvoices * 10) / 10 : 0,
    topProducts,
    currencyCode: state.company.currency || 'TND',
    computedSegment: {
      label: computedLabel,
      confidence: totalInvoices >= 2 ? 'HIGH' : totalInvoices === 1 ? 'MEDIUM' : 'LOW',
      summary: totalInvoices > 0 ? `${totalInvoices} facture(s) — ${totalRevenue.toFixed(3)} ${state.company.currency || 'TND'}` : 'Aucune facture enregistrée',
      totalInvoices,
      purchaseFrequencyPerMonth: totalInvoices,
      averageBasket,
      daysSinceFirstPurchase: daysSinceFirst,
      daysSinceLastPurchase: daysSinceLast,
    },
  };
}

api.get('/customers/search-paged', (req, res) => {
  const list = state.customers.map(normalizeCustomerRecord).filter((c) => matchesSearch(c, req.query.q || req.query.search));
  res.json(paginate(list, req.query.page, req.query.pageSize || req.query.size));
});
api.get('/customers/search', (req, res) => {
  const list = state.customers.map(normalizeCustomerRecord).filter((c) => matchesSearch(c, req.query.q || req.query.search));
  res.json(paginate(list, req.query.page, req.query.pageSize || req.query.size));
});
api.get('/customers', (req, res) => {
  const list = state.customers.map(normalizeCustomerRecord).filter((c) => matchesSearch(c, req.query.q || req.query.search));
  res.json(paginate(list, req.query.page, req.query.pageSize || req.query.size));
});
api.get('/customers/:id/insights', (req, res) => {
  const c = state.customers.find((x) => String(x.id) === String(req.params.id));
  return c ? res.json(buildCustomerInsights(normalizeCustomerRecord(c))) : res.status(404).json({ message: 'Customer not found' });
});
api.get('/customers/:id/segment', (req, res) => {
  const c = state.customers.find((x) => String(x.id) === String(req.params.id));
  if (!c) return res.status(404).json({ message: 'Customer not found' });
  const ins = buildCustomerInsights(normalizeCustomerRecord(c));
  return res.json({
    customerId: c.id,
    segment: c.segment || ins.computedSegment.label,
    computedLabel: ins.computedSegment.label,
    confidence: ins.computedSegment.confidence,
    summary: ins.computedSegment.summary,
  });
});
api.get('/customers/:id', (req, res) => {
  const c = state.customers.find((x) => String(x.id) === String(req.params.id));
  return c ? res.json(normalizeCustomerRecord(c)) : res.status(404).json({ message: 'Customer not found' });
});
api.post('/customers', (req, res) => {
  const nextId = state.customers.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
  const c = normalizeCustomerRecord({ id: nextId, ...req.body, totalSpent: 0, createdAt: nowIso(), updatedAt: nowIso() });
  state.customers.push(c);
  res.status(201).json(c);
});
api.put('/customers/:id', (req, res) => {
  const idx = state.customers.findIndex((x) => String(x.id) === String(req.params.id));
  if (idx < 0) return res.status(404).json({ message: 'Customer not found' });
  state.customers[idx] = normalizeCustomerRecord({ ...state.customers[idx], ...req.body, id: state.customers[idx].id, updatedAt: nowIso() });
  res.json(state.customers[idx]);
});
api.delete('/customers/:id', (req, res) => {
  const idx = state.customers.findIndex((x) => String(x.id) === String(req.params.id));
  if (idx < 0) return res.status(404).json({ message: 'Customer not found' });
  state.customers.splice(idx, 1);
  res.status(204).end();
});

// Suppliers
function normalizeSupplierRecord(s) {
  return {
    ...s,
    code: s.code || s.id.toUpperCase(),
    matriculeFiscal: s.matriculeFiscal || '',
    contactEmail: s.contactEmail ?? s.email ?? '',
    email: s.email ?? s.contactEmail ?? '',
    phone: s.phone ?? '',
    active: s.active !== false,
  };
}
api.get('/admin/procurement/suppliers', (req, res) => {
  let list = state.suppliers.map(normalizeSupplierRecord);
  if (req.query.active === 'true' || req.query.active === 'false') {
    const want = req.query.active === 'true';
    list = list.filter((s) => Boolean(s.active) === want);
  }
  list = list.filter((s) => matchesSearch(s, req.query.q || req.query.search));
  res.json(paginate(list, req.query.page, req.query.pageSize || req.query.size));
});
api.get('/admin/procurement/suppliers/:id', (req, res) => {
  const s = state.suppliers.find((x) => x.id === req.params.id);
  return s ? res.json(normalizeSupplierRecord(s)) : res.status(404).json({ message: 'Supplier not found' });
});
api.post('/admin/procurement/suppliers', (req, res) => {
  const s = normalizeSupplierRecord({ id: uid('sup'), active: true, ...req.body });
  state.suppliers.push(s);
  res.status(201).json(s);
});
api.put('/admin/procurement/suppliers/:id', (req, res) => {
  const idx = state.suppliers.findIndex((x) => x.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Supplier not found' });
  state.suppliers[idx] = normalizeSupplierRecord({ ...state.suppliers[idx], ...req.body, id: state.suppliers[idx].id });
  res.json(state.suppliers[idx]);
});
api.patch('/admin/procurement/suppliers/:id/activation', (req, res) => {
  const idx = state.suppliers.findIndex((x) => x.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Supplier not found' });
  state.suppliers[idx].active = Boolean(req.body?.active);
  res.json(normalizeSupplierRecord(state.suppliers[idx]));
});

// Purchase Orders & Receiving
function resolveFactorToBase(product, unit) {
  const baseUnit = String(product?.unitHierarchy?.baseUnit || 'PIECE').toUpperCase();
  const u = String(unit || baseUnit).toUpperCase();
  if (u === baseUnit) return { baseUnit, factorToBase: 1 };
  const rule = (product?.unitHierarchy?.rules || []).find((r) => String(r.fromUnit).toUpperCase() === u);
  return { baseUnit, factorToBase: Number(rule?.factorToBase ?? rule?.factor ?? 1) || 1 };
}

function recalcPoTotals(po) {
  po.totalTTC = Math.round((po.lines || []).reduce((s, l) => s + Number(l.totalTTC || 0), 0) * 1000) / 1000;
  return po;
}

api.get('/admin/procurement/purchase-orders', (req, res) => {
  let list = (state.purchaseOrders || []).slice();
  if (req.query.status && String(req.query.status).toUpperCase() !== 'ALL') {
    list = list.filter((po) => String(po.status).toUpperCase() === String(req.query.status).toUpperCase());
  }
  if (req.query.supplierId) {
    list = list.filter((po) => po.supplierId === String(req.query.supplierId));
  }
  if (req.query.search || req.query.q) {
    list = list.filter((po) => matchesSearch(po, req.query.search || req.query.q));
  }
  res.json(paginate(list, req.query.page, req.query.pageSize || req.query.size));
});
api.get('/admin/procurement/purchase-orders/:id', (req, res) => {
  const po = (state.purchaseOrders || []).find((x) => x.id === req.params.id);
  return po ? res.json(po) : res.status(404).json({ message: 'Purchase order not found' });
});
api.post('/admin/procurement/purchase-orders', (req, res) => {
  const b = req.body || {};
  const supplier = state.suppliers.find((s) => s.id === b.supplierId);
  const lines = (b.lines || []).map((l) => {
    const prod = state.products.find((p) => p.id === l.productId);
    const { baseUnit, factorToBase } = resolveFactorToBase(prod, l.unit);
    const qty = Number(l.quantity || 0);
    const unitPriceHT = Number(l.unitPrice || 0);
    const grossHT = Math.round(qty * unitPriceHT * 1000) / 1000;
    const vatRate = l.vatApplicable === false ? 0 : Number(l.vatRate ?? prod?.pricing?.tauxTva ?? 19);
    const vatAmount = Math.round(grossHT * (vatRate / 100) * 1000) / 1000;
    const totalTTC = Math.round((grossHT + vatAmount) * 1000) / 1000;
    return {
      productId: l.productId,
      productName: prod?.nom || l.productId,
      productSku: prod?.sku || '',
      unit: String(l.unit || baseUnit).toUpperCase(),
      baseUnit,
      factorToBase,
      orderedQuantity: qty,
      receivedQuantity: 0,
      unitPriceHT,
      grossHT,
      discountType: l.discountType || null,
      discountValue: l.discountValue ?? null,
      discountAmount: 0,
      netHT: grossHT,
      vatApplicable: l.vatApplicable !== false,
      vatRate,
      vatAmount,
      totalTTC,
      status: 'PENDING',
      remainingQuantity: qty,
      receivable: false,
    };
  });
  const po = recalcPoTotals({
    id: `po-${nowIso().slice(0, 4)}-${String((state.purchaseOrders || []).length + 1).padStart(3, '0')}`,
    supplierId: b.supplierId,
    supplierName: supplier?.name || b.supplierId,
    supplierCode: supplier?.code || '',
    supplierInvoiceRef: b.supplierInvoiceRef || null,
    locationCode: b.locationCode || 'DEP-01',
    currency: b.currency || state.company.currency || 'TND',
    status: 'DRAFT',
    totalTTC: 0,
    createdAt: nowIso(),
    approvedAt: null,
    closedAt: null,
    createdBy: 'Admin Demo',
    lines,
    receiptHistory: [],
  });
  state.purchaseOrders.unshift(po);
  recordAuditEvent(req.user, {
    action: 'PO_CREATE',
    category: 'BUSINESS',
    entityType: 'PURCHASE_ORDER',
    entityId: po.id,
    reference: po.id,
    result: 'SUCCESS',
    details: `Commande ${po.id} (${po.supplierName}) — ${po.totalTTC.toFixed(3)} ${po.currency}`,
    changes: [{ field: 'status', before: 'NONE', after: po.status }],
  });
  res.status(201).json(po);
});
api.post('/admin/procurement/purchase-orders/:id/submit', (req, res) => {
  const po = (state.purchaseOrders || []).find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Purchase order not found' });
  if (po.status !== 'DRAFT') return res.status(400).json({ message: 'Only DRAFT orders can be submitted' });
  po.status = 'PENDING';
  res.status(204).end();
});
api.post('/admin/procurement/purchase-orders/:id/approve', (req, res) => {
  const po = (state.purchaseOrders || []).find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Purchase order not found' });
  if (po.status !== 'PENDING') return res.status(400).json({ message: 'Only PENDING orders can be approved' });
  po.status = 'APPROVED';
  po.approvedAt = nowIso();
  for (const l of po.lines) l.receivable = l.remainingQuantity > 0;
  res.status(204).end();
});
api.post('/admin/procurement/purchase-orders/:id/cancel', (req, res) => {
  const po = (state.purchaseOrders || []).find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Purchase order not found' });
  if (po.status === 'CLOSED') return res.status(400).json({ message: 'Closed orders cannot be cancelled' });
  po.status = 'CANCELLED';
  for (const l of po.lines) l.receivable = false;
  res.status(204).end();
});
api.post('/admin/procurement/receiving/:id/receive-line', (req, res) => {
  const po = (state.purchaseOrders || []).find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Purchase order not found' });
  if (po.status !== 'APPROVED' && po.status !== 'RECEIVING') {
    return res.status(400).json({ success: false, error: 'Order is not receivable in current status' });
  }
  const idx = Number(req.body?.lineIndex);
  const qty = Number(req.body?.quantity);
  const line = po.lines[idx];
  if (!line || !Number.isFinite(qty) || qty <= 0 || qty > line.remainingQuantity) {
    return res.status(400).json({ success: false, error: 'Invalid receiving quantity' });
  }
  const factor = Number(line.factorToBase || 1);
  const baseQtyAdded = Math.round(qty * factor * 1000) / 1000;
  const baseUnit = line.baseUnit || line.unit || 'PIECE';
  const prod = state.products.find((p) => p.id === line.productId);
  const prevBalance = Number(prod?.stockTotal || 0);
  const newBalance = Math.round((prevBalance + baseQtyAdded) * 1000) / 1000;
  if (prod) {
    prod.stockTotal = newBalance;
    prod.statut = newBalance <= 0 ? 'OUT_OF_STOCK' : newBalance <= 10 ? 'LOW_STOCK' : 'IN_STOCK';
    const unitCost = Number(prod.pricing?.prixAchat || 0);
    const unitSale = Number(prod.pricing?.prixVente || prod.prixVente || 0);
    prod.valeurStock = Math.round(newBalance * unitCost * 1000) / 1000;
    prod.valeurCommerciale = Math.round(newBalance * unitSale * 1000) / 1000;
    const stockKey = Object.keys(prod.stock || {})[0] || baseUnit;
    if (!prod.stock) prod.stock = {};
    if (!prod.stock[stockKey]) {
      prod.stock[stockKey] = { unite: stockKey, quantiteActuelle: 0, statut: prod.statut, localisation: po.locationCode, quantitesParLocalisation: {} };
    }
    prod.stock[stockKey].quantiteActuelle = newBalance;
    prod.stock[stockKey].statut = prod.statut;
    const qMap = prod.stock[stockKey].quantitesParLocalisation || (prod.stock[stockKey].quantitesParLocalisation = {});
    qMap[po.locationCode] = Math.round((Number(qMap[po.locationCode] || 0) + baseQtyAdded) * 1000) / 1000;
  }

  const movId = uid('mov');
  const mov = {
    id: movId,
    productId: line.productId,
    productName: line.productName || prod?.nom || line.productId,
    sku: line.productSku || prod?.sku || '',
    type: 'ENTREE',
    quantityDelta: baseQtyAdded,
    quantite: baseQtyAdded,
    unit: baseUnit,
    unite: baseUnit,
    previousBalance: prevBalance,
    newBalance,
    locationCode: po.locationCode,
    reference: req.body?.supplierInvoiceRef || po.id,
    timestamp: nowIso(),
    createdAt: nowIso(),
    user: 'Admin Demo',
    performedBy: 'Admin Demo',
  };
  state.movements.unshift(mov);

  line.receivedQuantity = Math.round((Number(line.receivedQuantity || 0) + qty) * 1000) / 1000;
  line.remainingQuantity = Math.max(0, Math.round((Number(line.orderedQuantity || 0) - line.receivedQuantity) * 1000) / 1000);
  line.status = line.remainingQuantity <= 0 ? 'COMPLETE' : 'PARTIAL';
  line.receivable = line.remainingQuantity > 0;

  if (req.body?.supplierInvoiceRef) po.supplierInvoiceRef = req.body.supplierInvoiceRef;
  if (!po.receiptHistory) po.receiptHistory = [];
  po.receiptHistory.unshift({
    id: uid('rcp'),
    lineIndex: idx,
    productId: line.productId,
    productName: line.productName || line.productId,
    unit: line.unit,
    quantityReceived: qty,
    baseUnit,
    factorToBase: factor,
    baseQuantityAdded: baseQtyAdded,
    locationCode: po.locationCode,
    movementId: movId,
    supplierInvoiceRef: req.body?.supplierInvoiceRef || po.supplierInvoiceRef || undefined,
    receivedBy: 'Admin Demo',
    receivedAt: nowIso(),
  });
  const allComplete = po.lines.every((l) => l.remainingQuantity <= 0);
  po.status = allComplete ? 'CLOSED' : 'RECEIVING';
  if (allComplete) po.closedAt = nowIso();
  recordAuditEvent(req.user, {
    action: 'PO_RECEIVE_LINE',
    category: 'STOCK',
    entityType: 'PURCHASE_ORDER',
    entityId: po.id,
    reference: req.body?.supplierInvoiceRef || po.id,
    result: 'SUCCESS',
    details: `Réception +${qty} ${line.unit} (+${baseQtyAdded} ${baseUnit}) sur ${po.locationCode}`,
    changes: [{ field: 'stockTotal', before: String(prevBalance), after: String(newBalance) }],
  });

  res.json({
    success: true,
    purchaseOrderId: po.id,
    lineIndex: idx,
    quantity: qty,
    baseUnit,
    factorToBase: factor,
    baseQuantityAdded: baseQtyAdded,
    movementId: movId,
    status: po.status,
  });
});

// Invoices
api.get('/factures', (req, res) => {
  const admin = isAdminUser(req.user);
  if (!admin && req.query.agentId && String(req.query.agentId) !== String(req.user.id)) {
    return denyForbidden(req, res, "Impossible de consulter les factures d'un autre agent.", 'FACTURE', String(req.query.agentId));
  }
  const list = filterInvoices({
    type: req.query.type,
    status: req.query.statut || req.query.status,
    origin: req.query.origin,
    sessionId: req.query.sessionId,
    agentId: admin ? req.query.agentId : req.user.id,
    customerId: req.query.customerId,
    supplierId: req.query.supplierId || req.query.fournisseurId,
    dateFrom: req.query.dateDebut || req.query.dateFrom,
    dateTo: req.query.dateFin || req.query.dateTo,
    search: req.query.search,
  });
  res.json({ ...paginate(list, req.query.page, req.query.pageSize || req.query.size), summary: makeInvoiceSummary(list) });
});
api.get('/factures/:id', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Accès interdit à une facture d'un autre agent.", 'FACTURE', inv.id);
  }
  return res.json(inv);
});
api.post('/factures', (req, res) => {
  const b = req.body || {};
  const ttc = Number(b.montantTTC || (b.lignes || []).reduce((s, l) => s + Number(l.quantite || 1) * Number(l.prixUnitaire || 0), 0));
  const type = b.typeFacture || b.type || 'VENTE';
  if (type === 'ACHAT' && !isAdminUser(req.user)) {
    return denyForbidden(req, res, "La création de factures d'achat est réservée aux administrateurs.", 'FACTURE', 'ACHAT');
  }
  const openSess = state.sessions.find((s) => s.status === 'OPEN' && s.agentId === req.user.id)
    || (isAdminUser(req.user) ? state.sessions.find((s) => s.status === 'OPEN') : null);
  const inv = {
    id: uid('inv'),
    type,
    nature: 'STANDARD',
    numeroFacture: b.numeroFacture || `${type === 'ACHAT' ? 'ACH' : 'FAC'}-2026-${String(state.invoices.length + 1).padStart(4, '0')}`,
    dateEmission: b.dateEmission || nowIso().slice(0, 10),
    acheteur: b.acheteur,
    vendeur: b.vendeur || { nom: state.company.companyName },
    fournisseur: b.fournisseur || (b.fournisseurId ? (state.suppliers.find((s) => s.id === b.fournisseurId)?.name || null) : null),
    fournisseurId: b.fournisseurId || null,
    lignes: (b.lignes || []).map((l, idx) => ({
      ...l, lineId: idx + 1,
      designation: l.designation || l.nomProduit,
      sousTotal: Number(l.quantite || 1) * Number(l.prixUnitaire || 0),
      totalTTC: Number(l.quantite || 1) * Number(l.prixUnitaire || 0),
      prixTtcSaisi: true,
    })),
    montantHT: Number(b.montantHT || Math.round((ttc / 1.19) * 1000) / 1000),
    tva: Number(b.tva || Math.round((ttc - ttc / 1.19) * 1000) / 1000),
    montantTTC: ttc, remiseGlobale: 0, netAEncaisser: ttc,
    montantPaye: 0, resteAPayer: ttc,
    modePaiement: b.modePaiement || 'ESPECES',
    statut: 'EN_ATTENTE', paymentStatus: 'UNPAID',
    stockImpacting: true,
    agentId: type === 'VENTE' && openSess ? openSess.agentId : req.user.id,
    agentName: type === 'VENTE' && openSess ? openSess.agentName : req.user.fullName,
    origin: type === 'VENTE' && openSess ? 'SESSION' : 'OUT_OF_SESSION',
    sessionId: type === 'VENTE' && openSess ? openSess.id : null,
    currencyCode: b.currencyCode || state.company.currency,
    historiquePaiements: [], historiqueRetours: [], dateCreation: nowIso(),
  };
  state.invoices.unshift(inv);
  recordAuditEvent(req.user, {
    action: 'INVOICE_CREATE',
    category: 'BUSINESS',
    entityType: 'FACTURE',
    entityId: inv.id,
    reference: inv.numeroFacture,
    result: 'SUCCESS',
    details: `${type === 'ACHAT' ? 'Facture achat' : 'Facture vente'} ${inv.numeroFacture} (${ttc.toFixed(3)} ${inv.currencyCode})`,
    changes: [{ field: 'statut', before: 'NONE', after: inv.statut }, { field: 'montantTTC', before: '0', after: ttc.toFixed(3) }],
  });
  res.status(201).json(inv);
});
api.delete('/factures/:id', (req, res) => {
  const idx = state.invoices.findIndex((i) => i.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Invoice not found' });
  const target = state.invoices[idx];
  if (!isAdminUser(req.user) && target.agentId !== req.user.id) {
    return denyForbidden(req, res, "Suppression refusée : cette facture appartient à un autre agent.", 'FACTURE', target.id);
  }
  if (normalizeStatusFilter(target.statut) !== 'EN_ATTENTE') {
    return res.status(400).json({ message: 'Only pending draft invoices can be deleted' });
  }
  state.invoices.splice(idx, 1);
  recordAuditEvent(req.user, {
    action: 'INVOICE_DELETE',
    category: 'BUSINESS',
    entityType: 'FACTURE',
    entityId: target.id,
    reference: target.numeroFacture,
    result: 'SUCCESS',
    details: `Suppression du brouillon ${target.numeroFacture}`,
    changes: [{ field: 'statut', before: target.statut, after: 'DELETED' }],
  });
  res.status(204).end();
});
api.patch('/factures/:id/validation', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Validation refusée : cette facture appartient à un autre agent.", 'FACTURE', inv.id);
  }
  const prevStatus = inv.statut;
  inv.statut = inv.resteAPayer === 0 ? 'PAYEE' : inv.montantPaye > 0 ? 'PARTIELLEMENT_PAYEE' : 'EN_ATTENTE';
  recordAuditEvent(req.user, {
    action: 'INVOICE_VALIDATE',
    category: 'BUSINESS',
    entityType: 'FACTURE',
    entityId: inv.id,
    reference: inv.numeroFacture,
    result: 'SUCCESS',
    details: `Validation de la facture ${inv.numeroFacture}`,
    changes: [{ field: 'statut', before: prevStatus, after: inv.statut }],
  });
  res.json(inv);
});
api.patch('/factures/:id/annulation', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Annulation refusée : cette facture appartient à un autre agent.", 'FACTURE', inv.id);
  }
  const prevStatus = inv.statut;
  inv.statut = 'ANNULEE';
  inv.paymentStatus = 'CANCELLED';
  inv.motifAnnulation = req.body?.motif || '';
  inv.dateAnnulation = nowIso();
  recordAuditEvent(req.user, {
    action: 'INVOICE_CANCEL',
    category: 'BUSINESS',
    entityType: 'FACTURE',
    entityId: inv.id,
    reference: inv.numeroFacture,
    result: 'SUCCESS',
    details: `Annulation facture ${inv.numeroFacture}${inv.motifAnnulation ? ' — ' + inv.motifAnnulation : ''}`,
    changes: [{ field: 'statut', before: prevStatus, after: 'ANNULEE' }],
  });
  res.json(inv);
});
api.patch('/factures/:id/paiement', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Paiement refusé : cette facture appartient à un autre agent.", 'FACTURE', inv.id);
  }
  const amount = Number(req.body?.montant || 0);
  const prevPaid = Number(inv.montantPaye || 0);
  inv.montantPaye = Math.round((prevPaid + amount) * 1000) / 1000;
  inv.resteAPayer = Math.max(0, Math.round((Number(inv.netAEncaisser ?? inv.montantTTC) - inv.montantPaye) * 1000) / 1000);
  const fullyPaid = inv.resteAPayer === 0;
  inv.paymentStatus = fullyPaid ? 'PAID' : 'PARTIALLY_PAID';
  inv.statut = fullyPaid ? 'PAYEE' : 'PARTIELLEMENT_PAYEE';
  inv.modePaiement = req.body?.modePaiement || inv.modePaiement || 'ESPECES';
  inv.historiquePaiements.push({
    id: uid('pay'), invoiceId: inv.id, numeroFacture: inv.numeroFacture,
    modePaiement: inv.modePaiement, montant: amount,
    cumulPaye: inv.montantPaye, resteApresPaiement: inv.resteAPayer,
    statut: inv.paymentStatus, datePaiement: nowIso(),
  });
  recordAuditEvent(req.user, {
    action: 'INVOICE_PAYMENT',
    category: 'BUSINESS',
    entityType: 'FACTURE',
    entityId: inv.id,
    reference: inv.numeroFacture,
    result: 'SUCCESS',
    details: `Encaissement +${amount.toFixed(3)} ${inv.currencyCode || 'TND'} (${inv.modePaiement})`,
    changes: [{ field: 'montantPaye', before: prevPaid.toFixed(3), after: inv.montantPaye.toFixed(3) }],
  });
  res.json(inv);
});
api.post('/factures/:id/retours', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Retour refusé : cette facture appartient à un autre agent.", 'FACTURE', inv.id);
  }
  const b = req.body || {};
  const line = b.ligneIndex != null ? inv.lignes[Number(b.ligneIndex)] : inv.lignes.find((l) => l.produitId === b.produitId);
  const qty = Number(b.quantite || 0);
  const unitPrice = Number(line?.prixUnitaire || 0);
  const montant = Math.round(qty * unitPrice * 1000) / 1000;
  const ret = {
    id: uid('ret'),
    invoiceId: inv.id,
    numeroFacture: inv.numeroFacture,
    ligneIndex: b.ligneIndex,
    produitId: b.produitId,
    nomProduit: line?.nomProduit || line?.designation || b.produitId,
    unite: b.unite || line?.unite || 'PIECE',
    quantite: qty,
    localisation: b.localisation || line?.localisation || 'MAG-01',
    prixUnitaire: unitPrice,
    montantAvoir: montant,
    montantTtcRetour: montant,
    motif: b.motif || '',
    stockMovementApplied: true,
    actif: true,
    dateRetour: nowIso(),
  };
  if (!inv.historiqueRetours) inv.historiqueRetours = [];
  inv.historiqueRetours.push(ret);
  recordAuditEvent(req.user, {
    action: 'INVOICE_RETURN',
    category: 'BUSINESS',
    entityType: 'FACTURE',
    entityId: inv.id,
    reference: inv.numeroFacture,
    result: 'SUCCESS',
    details: `Retour ${qty} ${ret.unite} (${ret.nomProduit}) — avoir ${montant.toFixed(3)} ${inv.currencyCode || 'TND'}`,
    changes: [{ field: 'retour', before: '0', after: `${qty} ${ret.unite}` }],
  });
  res.status(201).json(inv);
});
api.patch('/factures/:id/retours/:returnId/annulation', (req, res) => {
  const inv = state.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!isAdminUser(req.user) && inv.agentId !== req.user.id) {
    return denyForbidden(req, res, "Annulation de retour refusée : cette facture appartient à un autre agent.", 'FACTURE', inv.id);
  }
  const ret = (inv.historiqueRetours || []).find((r) => r.id === req.params.returnId);
  if (!ret) return res.status(404).json({ message: 'Return not found' });
  ret.actif = false;
  ret.motifAnnulation = req.body?.motif || '';
  ret.dateAnnulation = nowIso();
  recordAuditEvent(req.user, {
    action: 'INVOICE_RETURN_CANCEL',
    category: 'BUSINESS',
    entityType: 'FACTURE',
    entityId: inv.id,
    reference: inv.numeroFacture,
    result: 'SUCCESS',
    details: `Annulation du retour ${ret.id}`,
    changes: [{ field: 'retour.actif', before: 'true', after: 'false' }],
  });
  res.json(inv);
});

// Users
api.get('/admin/users', (req, res) => {
  res.json(paginate(state.users.map(({ password: _pw, ...u }) => u), req.query.page, req.query.pageSize || req.query.size));
});
api.get('/admin/users/:id', (req, res) => {
  const found = state.users.find((u) => u.id === req.params.id);
  if (!found) return res.status(404).json({ message: 'User not found' });
  const { password: _pw, ...safe } = found;
  res.json(safe);
});

// Enterprise config & catalog
api.get('/enterprise/config', (_req, res) => res.json(state.enterpriseConfig));
api.put('/enterprise/config/profiles', (req, res) => {
  const active = new Set(req.body?.activeProfiles || []);
  state.enterpriseConfig.profiles = state.enterpriseConfig.profiles.map((p) => ({ ...p, active: active.has(p.key) }));
  res.json(state.enterpriseConfig);
});
api.patch('/enterprise/config/modules/:key', (req, res) => {
  state.enterpriseConfig.modules = state.enterpriseConfig.modules.map((m) =>
    m.key === req.params.key && !m.coreLocked ? { ...m, enabled: Boolean(req.body?.enabled) } : m
  );
  res.json(state.enterpriseConfig);
});
api.get('/catalog/brands', (_req, res) => res.json(state.brands));
api.get('/catalog/attributes', (_req, res) => res.json(state.attributes));

// Sessions (strictly cross-linked)
api.get('/admin/daily-sessions/presence-summary', (_req, res) => {
  const s = computeSessionsSummary();
  res.json({
    agentsPresent: s.present,
    activeAgents: s.open,
    agentsAbsent: s.absent,
    agentsSuspended: s.suspended,
    sessionsOpened: s.open,
    sessionsOpen: s.open,
    sessionsScheduledToday: s.scheduled,
    sessionsClosedToday: s.closed,
    sessionsAutoClosed: s.autoClosed,
    totalAgents: state.users.filter((u) => u.role === 'AGENT').length,
  });
});
api.get('/admin/daily-sessions', (req, res) => {
  let list = state.sessions.slice();
  if (req.query.status && req.query.status !== 'ALL') list = list.filter((s) => s.status === req.query.status);
  if (req.query.agentId) list = list.filter((s) => s.agentId === req.query.agentId);
  res.json({ ...paginate(list, req.query.page, req.query.size || req.query.pageSize), summary: computeSessionsSummary() });
});
api.get('/admin/daily-sessions/:id', (req, res) => {
  const detail = buildSessionDetail(req.params.id);
  return detail ? res.json(detail) : res.status(404).json({ message: 'Session not found' });
});
api.get('/agent/daily-sessions/current', (req, res) => {
  res.json(state.sessions.find((s) => s.status === 'OPEN' && s.agentId === req.user.id) || null);
});
api.post('/agent/daily-sessions/open', (req, res) => {
  const existing = state.sessions.find((s) => s.status === 'OPEN' && s.agentId === req.user.id);
  if (existing) return res.json(existing);
  const openingCash = Number(req.body?.openingCash ?? 0) || 0;
  const sess = {
    id: uid('sess'),
    agentId: req.user.id,
    agentName: req.user.fullName,
    sessionDate: nowIso().slice(0, 10),
    status: 'OPEN',
    presenceStatus: 'PRESENT',
    openedAt: nowIso(),
    closedAt: null,
    openingCash,
    currentCash: openingCash,
    salesInvoiceCount: 0,
    paymentCount: 0,
    returnCount: 0,
    stockTransferCount: 0,
    totalSalesAmount: 0,
    totalRevenue: 0,
    totalReturnAmount: 0,
    remainingToCollect: 0,
    legacySnapshot: false,
    autoClosed: false,
    movements: [],
  };
  state.sessions.unshift(sess);
  recordAuditEvent(req.user, {
    action: 'SESSION_OPEN',
    category: 'SECURITY',
    entityType: 'SESSION',
    entityId: sess.id,
    reference: sess.id,
    result: 'SUCCESS',
    details: `Ouverture session (${req.user.fullName})`,
    changes: [{ field: 'status', before: 'NONE', after: 'OPEN' }],
  });
  return res.status(201).json(sess);
});
api.post('/agent/daily-sessions/close', (req, res) => {
  const sess = state.sessions.find((s) => s.status === 'OPEN' && s.agentId === req.user.id);
  if (!sess) return res.status(404).json({ message: 'No open session for current user' });
  sess.status = 'CLOSED';
  sess.closedAt = nowIso();
  sess.closeNote = req.body?.closeNote || '';
  if (req.body?.declaredCash != null) sess.declaredCash = Number(req.body.declaredCash);
  recordAuditEvent(req.user, {
    action: 'SESSION_CLOSE',
    category: 'SECURITY',
    entityType: 'SESSION',
    entityId: sess.id,
    reference: sess.id,
    result: 'SUCCESS',
    details: `Clôture session (${req.user.fullName})${sess.closeNote ? ' — ' + sess.closeNote : ''}`,
    changes: [{ field: 'status', before: 'OPEN', after: 'CLOSED' }],
  });
  return res.json(sess);
});
api.get('/agent/daily-sessions/history', (req, res) => {
  const own = state.sessions.filter((s) => s.agentId === req.user.id || isAdminUser(req.user));
  res.json({ ...paginate(own, req.query.page, req.query.size || req.query.pageSize), summary: computeSessionsSummary(own) });
});
api.get('/agent/daily-sessions/overview', (req, res) => {
  const own = isAdminUser(req.user) ? state.sessions : state.sessions.filter((s) => s.agentId === req.user.id);
  const active = own.find((s) => s.status === 'OPEN') || null;
  res.json({
    activeSession: active,
    upcomingSessions: [],
    todaySessions: own.filter((s) => s.sessionDate === nowIso().slice(0, 10)),
    recentSessions: own,
    summary: computeSessionsSummary(own),
    todaySales: {
      count: active?.salesInvoiceCount ?? 0,
      revenue: active?.totalRevenue ?? 0,
      totalTtc: active?.totalSalesAmount ?? 0,
    },
  });
});
api.get('/agent/daily-sessions/:id', (req, res) => {
  const detail = buildSessionDetail(req.params.id);
  if (!detail) return res.status(404).json({ message: 'Session not found' });
  if (!isAdminUser(req.user) && detail.session.agentId !== req.user.id) {
    return denyForbidden(req, res, "Accès interdit à la session d'un autre agent.", 'SESSION', req.params.id);
  }
  return res.json(detail);
});

// Inventory sessions (for Stock dashboard & Inventory reports)
api.get('/inventory-sessions', (req, res) => res.json(paginate(state.inventorySessions, req.query.page, req.query.size || req.query.pageSize)));

// Backups, Data Exchange, Audits
api.get('/admin/backups', (_req, res) => res.json(state.backups));
api.post('/admin/backups', (req, res) => {
  const b = {
    id: uid('bkp'), label: req.body?.label || 'Sauvegarde manuelle (démo)',
    createdAt: nowIso(), type: 'FULL_SNAPSHOT', sizeBytes: 24576,
    counts: { products: state.products.length, categories: state.categories.length, customers: state.customers.length, suppliers: state.suppliers.length, invoices: state.invoices.length },
  };
  state.backups.unshift(b);
  res.status(201).json(b);
});
api.get('/data-exchange/history', (_req, res) => res.json(state.exchangeHistory));
api.get('/audits', (req, res) => {
  let list = filterByDateRange(state.audits, 'timestamp', req.query.dateDebut, req.query.dateFin);
  if (req.query.action) {
    const act = String(req.query.action).trim().toLowerCase();
    list = list.filter((a) => String(a.action || '').toLowerCase().includes(act));
  }
  if (req.query.category && String(req.query.category).toUpperCase() !== 'ALL') {
    const cat = String(req.query.category).toUpperCase();
    list = list.filter((a) => String(a.category || 'BUSINESS').toUpperCase() === cat);
  }
  if (req.query.entityType && String(req.query.entityType).toUpperCase() !== 'ALL') {
    const ent = String(req.query.entityType).toUpperCase();
    list = list.filter((a) => String(a.entityType || a.entity || '').toUpperCase() === ent);
  }
  if (req.query.userId) {
    list = list.filter((a) => String(a.userId || '') === String(req.query.userId));
  }
  const resultFilter = req.query.result || req.query.status;
  if (resultFilter && String(resultFilter).toUpperCase() !== 'ALL') {
    const rf = String(resultFilter).toUpperCase();
    list = list.filter((a) => String(a.result || a.status || 'SUCCESS').toUpperCase() === rf);
  }
  if (req.query.q) {
    list = list.filter((a) => matchesSearch(a, req.query.q));
  }
  const summary = {
    total: state.audits.length,
    filtered: list.length,
    securityCount: state.audits.filter((a) => a.category === 'SECURITY').length,
    businessCount: state.audits.filter((a) => a.category === 'BUSINESS').length,
    stockCount: state.audits.filter((a) => a.category === 'STOCK').length,
    deniedCount: state.audits.filter((a) => (a.result || a.status) === 'DENIED').length,
    partialCount: state.audits.filter((a) => a.partial).length,
  };
  res.json({
    ...paginate(list, req.query.page, req.query.pageSize || req.query.size || 25),
    summary,
    actors: state.users.map((u) => ({ id: u.id, fullName: u.fullName, role: u.role })),
  });
});
api.get('/admin/intents/inbox', (_req, res) => res.json([]));
api.get('/admin/intents/recent', (_req, res) => res.json([]));

// Explicit honest fallback for unimplemented /api/* endpoints
api.all('*', (req, res) => {
  if (req.method === 'GET') {
    const p = req.path.toLowerCase();
    if (p.includes('paged') || p.includes('sessions') || p.includes('transfers') || p.includes('returns') || p.includes('promotions') || p.includes('services') || p.includes('orders')) {
      return res.json(paginate([], req.query.page, req.query.pageSize || req.query.size));
    }
    return res.json([]);
  }
  return res.status(501).json({
    error: 'Not available in preview backend',
    message: `L'action ${req.method} /api${req.path} n'est pas disponible dans le serveur de prévisualisation.`,
    code: 'PREVIEW_UNSUPPORTED',
    previewUnsupported: true,
  });
});

app.use('/api', api);

// ─── Serve Compiled Angular SPA ─────────────────────────────────────────────
if (fs.existsSync(STATIC_DIR)) {
  app.use(express.static(STATIC_DIR, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => {
    const indexPath = path.join(STATIC_DIR, 'index.html');
    res.sendFile(indexPath);
  });
} else {
  app.get('*', (_req, res) => {
    res.status(503).send('<h1>SMP Lite is building…</h1><p>Run <code>npm run build</code> to generate the frontend bundle.</p>');
  });
}

app.listen(PORT, HOST, () => {
  console.log(`SMP Lite preview server (reconciled in-memory fixtures + PDF/CSV exports) running at http://${HOST}:${PORT}`);
});

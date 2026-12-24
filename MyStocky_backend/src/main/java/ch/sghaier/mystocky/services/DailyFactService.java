package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.services.pos.CashReconciliationEngine;
import ch.sghaier.mystocky.services.pricing.VatService;
import ch.sghaier.mystocky.domain.entity.AgentDailyFinancialFactJpa;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionEventJpa;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.SessionStatus;
import ch.sghaier.mystocky.domain.entity.CustomerDailySalesFactJpa;
import ch.sghaier.mystocky.domain.entity.DailyFinancialFactJpa;
import ch.sghaier.mystocky.domain.entity.DailyStockFactJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.entity.ProductDailySalesFactJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductPricingJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailyFinancialFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionEventRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerDailySalesFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaDailyFinancialFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaDailyStockFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductDailySalesFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductPricingRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import ch.sghaier.mystocky.utilities.UnitResolver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class DailyFactService {

    private static final Logger log = LoggerFactory.getLogger(DailyFactService.class);
    private static final int SCALE = 3;

    private final JpaInvoiceRepository invoiceRepo;
    private final JpaInvoiceLineRepository lineRepo;
    private final JpaProductRepository productRepo;
    private final JpaProductPricingRepository pricingRepo;
    private final JpaStockBalanceRepository balanceRepo;
    private final JpaStockMovementRepository movementRepo;
    private final JpaProductUnitRepository unitRepo;
    private final JpaDailyFinancialFactRepository financialFactRepo;
    private final JpaDailyStockFactRepository stockFactRepo;
    private final JpaProductDailySalesFactRepository productSalesFactRepo;
    private final JpaAgentDailyFinancialFactRepository agentFinancialFactRepo;
    private final JpaCustomerDailySalesFactRepository customerSalesFactRepo;
    private final JpaCustomerRepository customerRepo;
    private final JpaAgentDailySessionRepository sessionRepo;
    private final JpaAgentDailySessionEventRepository sessionEventRepo;
    private final CashReconciliationEngine reconciliationEngine;
    private final VatService vatService;

    public DailyFactService(
            JpaInvoiceRepository invoiceRepo,
            JpaInvoiceLineRepository lineRepo,
            JpaProductRepository productRepo,
            JpaProductPricingRepository pricingRepo,
            JpaStockBalanceRepository balanceRepo,
            JpaStockMovementRepository movementRepo,
            JpaProductUnitRepository unitRepo,
            JpaDailyFinancialFactRepository financialFactRepo,
            JpaDailyStockFactRepository stockFactRepo,
            JpaProductDailySalesFactRepository productSalesFactRepo,
            JpaAgentDailyFinancialFactRepository agentFinancialFactRepo,
            JpaCustomerDailySalesFactRepository customerSalesFactRepo,
            JpaCustomerRepository customerRepo,
            JpaAgentDailySessionRepository sessionRepo,
            JpaAgentDailySessionEventRepository sessionEventRepo,
            CashReconciliationEngine reconciliationEngine,
            VatService vatService
    ) {
        this.invoiceRepo = invoiceRepo;
        this.lineRepo = lineRepo;
        this.productRepo = productRepo;
        this.pricingRepo = pricingRepo;
        this.balanceRepo = balanceRepo;
        this.movementRepo = movementRepo;
        this.unitRepo = unitRepo;
        this.financialFactRepo = financialFactRepo;
        this.stockFactRepo = stockFactRepo;
        this.productSalesFactRepo = productSalesFactRepo;
        this.agentFinancialFactRepo = agentFinancialFactRepo;
        this.customerSalesFactRepo = customerSalesFactRepo;
        this.customerRepo = customerRepo;
        this.sessionRepo = sessionRepo;
        this.sessionEventRepo = sessionEventRepo;
        this.reconciliationEngine = reconciliationEngine;
        this.vatService = vatService;
    }

    @Transactional
    @CacheEvict(cacheNames = {"financialFacts", "productSalesFacts", "stockFacts", "customerSalesFacts"}, allEntries = true)
    public void buildDailyFacts(LocalDate date) {
        log.info("Building daily facts for {}", date);

        Map<String, ProductPricingJpa> pricingByProduct = pricingRepo.findAll().stream()
                .filter(p -> p.getProductId() != null)
                .collect(Collectors.toMap(
                        ProductPricingJpa::getProductId,
                        p -> p,
                        (a, b) -> a
                ));

        buildFinancialFact(date, pricingByProduct);
        buildStockFact(date, pricingByProduct);
        buildProductSalesFacts(date, pricingByProduct);
        buildAgentFinancialFacts(date, pricingByProduct);
        buildCustomerFacts(date, pricingByProduct);
        log.info("Daily facts built for {}", date);
    }

    @Transactional
    public void buildFinancialFact(LocalDate date, Map<String, ProductPricingJpa> pricingByProduct) {
        LocalDateTime dayStart = date.atStartOfDay();
        LocalDateTime dayEnd = date.atTime(LocalTime.MAX);

        List<InvoiceJpa> paidInvoices = invoiceRepo.findByStatutAndDatePaiementBetween("PAYEE", dayStart, dayEnd);
        List<InvoiceJpa> allInvoices = invoiceRepo.findByDateCreationBetweenAndStatut(dayStart, dayEnd, "ANNULEE");

        String paidInvoiceType = "VENTE";
        List<InvoiceJpa> paidSales = paidInvoices.stream()
                .filter(i -> paidInvoiceType.equals(i.getType()))
                .toList();

        int totalInvoiceCount = allInvoices.size();
        int paidCount = paidSales.size();

        BigDecimal revenueTtc = paidSales.stream()
                .map(i -> BigDecimal.valueOf(i.getMontantTtc() != null ? i.getMontantTtc() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal revenueHt = paidSales.stream()
                .map(i -> BigDecimal.valueOf(i.getMontantHt() != null ? i.getMontantHt() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal vatAmount = paidSales.stream()
                .map(i -> BigDecimal.valueOf(i.getTva() != null ? i.getTva() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal costHt = estimateCostHt(paidSales, pricingByProduct);

        BigDecimal grossProfitHt = revenueHt.subtract(costHt);

        BigDecimal avgTicket = paidCount > 0
                ? revenueTtc.divide(BigDecimal.valueOf(paidCount), SCALE, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        double paymentRate = totalInvoiceCount > 0
                ? (double) paidCount / totalInvoiceCount * 100.0
                : 0.0;

        LocalDateTime now = LocalDateTime.now();
        financialFactRepo.deleteByFactDate(date);

        DailyFinancialFactJpa fact = new DailyFinancialFactJpa();
        fact.setFactDate(date);
        fact.setRevenueTtc(revenueTtc.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
        fact.setRevenueHt(revenueHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
        fact.setVatAmount(vatAmount.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
        fact.setCostHt(costHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
        fact.setGrossProfitHt(grossProfitHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
        fact.setInvoiceCount(totalInvoiceCount);
        fact.setPaidInvoiceCount(paidCount);
        fact.setAverageTicketTtc(avgTicket.doubleValue());
        fact.setPaymentRate(paymentRate);
        fact.setCreatedAt(now);
        fact.setUpdatedAt(now);
        financialFactRepo.save(fact);
    }

    private BigDecimal estimateCostHt(List<InvoiceJpa> invoices, Map<String, ProductPricingJpa> pricingByProduct) {
        if (invoices.isEmpty()) return BigDecimal.ZERO;

        List<String> invoiceIds = invoices.stream()
                .map(InvoiceJpa::getId)
                .toList();

        List<InvoiceLineJpa> lines = lineRepo.findByInvoice_IdIn(invoiceIds);

        BigDecimal totalCost = BigDecimal.ZERO;
        for (InvoiceLineJpa line : lines) {
            if (line.getProductId() == null || Boolean.TRUE.equals(line.getHorsStock())) continue;

            if (line.getCoutTotalHT() != null) {
                totalCost = totalCost.add(line.getCoutTotalHT());
            }
            // R2.2-F: Never fallback to current ProductPricingJpa if historical cost is missing.
        }

        return totalCost;
    }

    @Transactional
    public void buildStockFact(LocalDate date, Map<String, ProductPricingJpa> pricingByProduct) {
        LocalDateTime dayStart = date.atStartOfDay();
        LocalDateTime dayEnd = date.atTime(LocalTime.MAX);

        List<String> activeProductIds = productRepo.findByActifTrue().stream()
                .map(p -> {
                    try {
                        return p.getId();
                    } catch (Exception e) {
                        return null;
                    }
                })
                .filter(id -> id != null)
                .toList();

        List<StockBalanceJpa> allBalances = balanceRepo.findAll();
        Map<String, List<StockBalanceJpa>> balancesByProduct = allBalances.stream()
                .filter(b -> b.getProductId() != null)
                .collect(Collectors.groupingBy(StockBalanceJpa::getProductId));

        List<ProductUnitJpa> allUnits = unitRepo.findAll();
        Map<String, List<ProductUnitJpa>> unitsByProduct = allUnits.stream()
                .filter(u -> u.getProductId() != null)
                .collect(Collectors.groupingBy(ProductUnitJpa::getProductId));

        BigDecimal stockValueTtc = BigDecimal.ZERO;
        BigDecimal stockValueHt = BigDecimal.ZERO;
        int lowStockCount = 0;

        for (String productId : activeProductIds) {
            ProductPricingJpa pricing = pricingByProduct.get(productId);

            // C4: use PricingDomainService as single source of truth for HT/TTC convention
            BigDecimal rawPrixAchat = pricing != null && pricing.getPrixAchat() != null
                    ? BigDecimal.valueOf(pricing.getPrixAchat())
                    : BigDecimal.ZERO;
            boolean tvaApplicable = pricing != null && Boolean.TRUE.equals(pricing.getTvaApplicable());
            BigDecimal tauxTva = pricing != null && pricing.getTauxTva() != null
                    ? BigDecimal.valueOf(pricing.getTauxTva())
                    : BigDecimal.ZERO;
            // tvaInclusePrixAchat is not stored on ProductPricingJpa; default is false (prixAchat = HT)
            ch.sghaier.mystocky.services.pricing.PricingDomainService.PriceCalculation calc =
                    ch.sghaier.mystocky.services.pricing.PricingDomainService.compute(
                            rawPrixAchat, BigDecimal.ZERO, null,
                            false, tvaApplicable, tauxTva
                    );
            BigDecimal prixAchatHt = calc.prixAchatHt;
            BigDecimal prixAchatTtc = tvaApplicable
                    ? ch.sghaier.mystocky.services.pricing.PricingDomainService.toTTC(prixAchatHt, calc.tauxTva)
                    : prixAchatHt;

            List<StockBalanceJpa> balances = balancesByProduct.get(productId);
            BigDecimal totalQty = BigDecimal.ZERO;
            if (balances != null) {
                totalQty = balances.stream()
                        .map(b -> BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0))
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
            }

            if (totalQty.compareTo(BigDecimal.ZERO) > 0) {
                stockValueHt = stockValueHt.add(prixAchatHt.multiply(totalQty));
                stockValueTtc = stockValueTtc.add(prixAchatTtc.multiply(totalQty));
            }

            boolean isLowStock = false;
            if (balances != null && unitsByProduct.containsKey(productId)) {
                List<ProductUnitJpa> units = unitsByProduct.get(productId);
                double minQty = units.stream()
                        .mapToDouble(u -> u.getMinQuantity() != null ? u.getMinQuantity() : 0.0)
                        .min().orElse(0.0);
                double totalQtyD = balances.stream()
                        .mapToDouble(b -> b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0)
                        .sum();
                if (totalQtyD <= minQty) {
                    isLowStock = true;
                }
            }
            if (isLowStock) lowStockCount++;
        }

        long movementInQty = movementRepo.countByTypeAndTimestampBetween("IN", dayStart, dayEnd);
        long movementOutQty = movementRepo.countByTypeAndTimestampBetween("OUT", dayStart, dayEnd);

        int activeProductCount = activeProductIds.size();

        LocalDateTime now = LocalDateTime.now();
        stockFactRepo.deleteByFactDate(date);

        DailyStockFactJpa fact = new DailyStockFactJpa();
        fact.setFactDate(date);
        fact.setStockValueTtc(stockValueTtc.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
        fact.setStockValueHt(stockValueHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
        fact.setMovementInQty((int) movementInQty);
        fact.setMovementOutQty((int) movementOutQty);
        fact.setLowStockProductCount(lowStockCount);
        fact.setActiveProductCount(activeProductCount);
        fact.setCreatedAt(now);
        fact.setUpdatedAt(now);
        stockFactRepo.save(fact);
    }

    @Transactional
    public void buildProductSalesFacts(LocalDate date, Map<String, ProductPricingJpa> pricingByProduct) {
        LocalDateTime dayStart = date.atStartOfDay();
        LocalDateTime dayEnd = date.atTime(LocalTime.MAX);

        List<InvoiceJpa> paidSales = invoiceRepo.findByStatutAndDatePaiementBetween("PAYEE", dayStart, dayEnd).stream()
                .filter(i -> "VENTE".equals(i.getType()))
                .toList();

        if (paidSales.isEmpty()) return;

        List<String> invoiceIds = paidSales.stream().map(InvoiceJpa::getId).toList();
        List<InvoiceLineJpa> lines = lineRepo.findByInvoice_IdIn(invoiceIds);

        Map<String, ProductJpa> productById = productRepo.findAll().stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

        Map<String, ProductDailySalesFactJpa> factMap = new java.util.HashMap<>();

        for (InvoiceLineJpa line : lines) {
            if (line.getProductId() == null || line.getHorsStock()) continue;
            double qty = line.getQuantite() != null ? line.getQuantite() : 0.0;
            if (qty <= 0) continue;

            String pid = line.getProductId();
            ProductDailySalesFactJpa fact = factMap.computeIfAbsent(pid, k -> {
                ProductDailySalesFactJpa f = new ProductDailySalesFactJpa();
                f.setFactDate(date);
                f.setProduct(productRepo.getReferenceById(pid));
                ProductJpa prod = productById.get(pid);
                f.setProductCategoryId(prod != null ? prod.getCategorieId() : null);
                f.setInvoiceCount(0);
                return f;
            });

            double sousTotal = line.getSousTotal() != null ? line.getSousTotal() : 0.0;
            ProductPricingJpa pricing = pricingByProduct.get(pid);

            fact.setQtySold(fact.getQtySold() + qty);
            fact.setRevenueTtc(fact.getRevenueTtc() + sousTotal);
            fact.setInvoiceCount(fact.getInvoiceCount() + 1);

            BigDecimal rate = BigDecimal.valueOf(pricing != null && pricing.getTauxTva() != null ? pricing.getTauxTva() : 0.0);
            boolean tvaApplicable = pricing != null && Boolean.TRUE.equals(pricing.getTvaApplicable());

            BigDecimal lineRevenueHt = line.getNetHT() != null
                    ? line.getNetHT()
                    : (tvaApplicable ? vatService.toHT(BigDecimal.valueOf(sousTotal), rate) : BigDecimal.valueOf(sousTotal));
            fact.setRevenueHt(fact.getRevenueHt() + lineRevenueHt.doubleValue());

            if (line.getCoutTotalHT() != null) {
                BigDecimal lineCostHt = line.getCoutTotalHT();
                fact.setCostHt(fact.getCostHt() + lineCostHt.doubleValue());
                BigDecimal lineGrossProfit = lineRevenueHt.subtract(lineCostHt);
                fact.setGrossProfitHt(fact.getGrossProfitHt() + lineGrossProfit.doubleValue());
            }
        }

        LocalDateTime now = LocalDateTime.now();
        productSalesFactRepo.deleteByFactDate(date);

        for (ProductDailySalesFactJpa fact : factMap.values()) {
            fact.setCreatedAt(now);
            fact.setUpdatedAt(now);
            productSalesFactRepo.save(fact);
        }

        log.info("Product sales facts built for {}: {} products", date, factMap.size());
    }

    @Transactional
    public void buildAgentFinancialFacts(LocalDate date, Map<String, ProductPricingJpa> pricingByProduct) {
        LocalDateTime dayStart = date.atStartOfDay();
        LocalDateTime dayEnd = date.atTime(LocalTime.MAX);

        List<AgentDailySessionJpa> sessions = sessionRepo.findBySessionDateAndStatus(date, SessionStatus.CLOSED);
        if (sessions.isEmpty()) {
            agentFinancialFactRepo.deleteByFactDate(date);
            log.info("No closed sessions for {}, agent facts cleared", date);
            return;
        }

        LocalDateTime now = LocalDateTime.now();
        agentFinancialFactRepo.deleteByFactDate(date);

        int built = 0;
        for (AgentDailySessionJpa session : sessions) {
            String agentId = session.getAgentId();
            if (agentId == null) continue;

            List<InvoiceJpa> agentInvoices = invoiceRepo.findByAgentIdAndDateEmissionBetween(agentId, dayStart, dayEnd);
            List<InvoiceJpa> paidSales = agentInvoices.stream()
                    .filter(i -> "VENTE".equals(i.getType()) && "PAYEE".equals(i.getStatut()))
                    .toList();
            List<InvoiceJpa> cancelled = agentInvoices.stream()
                    .filter(i -> "ANNULEE".equals(i.getStatut()))
                    .toList();

            int totalInvoiceCount = agentInvoices.size() - cancelled.size();
            int paidCount = paidSales.size();

            BigDecimal revenueTtc = paidSales.stream()
                    .map(i -> BigDecimal.valueOf(safeDouble(i.getMontantTtc())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal revenueHt = paidSales.stream()
                    .map(i -> BigDecimal.valueOf(safeDouble(i.getMontantHt())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal vatAmount = paidSales.stream()
                    .map(i -> BigDecimal.valueOf(safeDouble(i.getTva())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            BigDecimal costHt = estimateAgentCostHt(paidSales, pricingByProduct);

            BigDecimal grossProfitHt = revenueHt.subtract(costHt).max(BigDecimal.ZERO);

            double productSoldQty = 0;
            if (!paidSales.isEmpty()) {
                List<String> paidIds = paidSales.stream().map(InvoiceJpa::getId).toList();
                List<InvoiceLineJpa> lines = lineRepo.findByInvoice_IdIn(paidIds);
                for (InvoiceLineJpa line : lines) {
                    if (line.getHorsStock()) continue;
                    productSoldQty += safeDouble(line.getQuantite());
                }
            }

            BigDecimal avgTicket = paidCount > 0
                    ? revenueTtc.divide(BigDecimal.valueOf(paidCount), SCALE, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;

            double paymentRate = totalInvoiceCount > 0
                    ? (double) paidCount / totalInvoiceCount * 100.0
                    : 0.0;

            double marginRate = revenueHt.compareTo(BigDecimal.ZERO) > 0
                    ? grossProfitHt.divide(revenueHt, SCALE + 2, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(100)).doubleValue()
                    : 0.0;

            int returnCount = session.getReturnCount();

            List<AgentDailySessionEventJpa> events = sessionEventRepo
                    .findBySessionIdOrderByTimestampDesc(session.getId(), org.springframework.data.domain.Pageable.unpaged())
                    .getContent();
            CashReconciliationEngine.ExpectedCashResult cashResult = reconciliationEngine.computeExpected(session, events);
            double declared = safeDouble(session.getDeclaredCash());
            double expected = cashResult.expected();
            String cashStatus = reconciliationEngine.computeCashStatus(declared, expected);

            String agentName = session.getAgentName();

            AgentDailyFinancialFactJpa fact = new AgentDailyFinancialFactJpa();
            fact.setFactDate(date);
            fact.setAgentId(agentId);
            fact.setAgentName(agentName);
            fact.setRevenueTtc(revenueTtc.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setRevenueHt(revenueHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setVatAmount(vatAmount.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setCostHt(costHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setGrossProfitHt(grossProfitHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setInvoiceCount(totalInvoiceCount);
            fact.setPaidInvoiceCount(paidCount);
            fact.setReturnCount(returnCount);
            fact.setProductSoldQty(productSoldQty);
            fact.setExpectedCash(expected);
            fact.setDeclaredCash(declared);
            fact.setCashDifference(safeDouble(session.getCashDifference()));
            fact.setCashStatus(cashStatus);
            fact.setAverageTicketTtc(avgTicket.doubleValue());
            fact.setPaymentRate(paymentRate);
            fact.setMarginRate(marginRate);
            fact.setCreatedAt(now);
            fact.setUpdatedAt(now);
            agentFinancialFactRepo.save(fact);
            built++;
        }

        log.info("Agent financial facts built for {}: {} agents", date, built);
    }

    private BigDecimal estimateAgentCostHt(List<InvoiceJpa> invoices, Map<String, ProductPricingJpa> pricingByProduct) {
        if (invoices.isEmpty()) return BigDecimal.ZERO;

        List<String> invoiceIds = invoices.stream().map(InvoiceJpa::getId).toList();
        List<InvoiceLineJpa> lines = lineRepo.findByInvoice_IdIn(invoiceIds);

        BigDecimal totalCost = BigDecimal.ZERO;
        for (InvoiceLineJpa line : lines) {
            if (line.getProductId() == null || Boolean.TRUE.equals(line.getHorsStock())) continue;
            if (line.getCoutTotalHT() != null) {
                totalCost = totalCost.add(line.getCoutTotalHT());
            }
        }
        return totalCost;
    }

    @Transactional
    public void buildCustomerFacts(LocalDate date, Map<String, ProductPricingJpa> pricingByProduct) {
        LocalDateTime dayStart = date.atStartOfDay();
        LocalDateTime dayEnd = date.atTime(LocalTime.MAX);

        List<InvoiceJpa> paidSales = invoiceRepo.findByStatutAndDatePaiementBetween("PAYEE", dayStart, dayEnd).stream()
                .filter(i -> "VENTE".equals(i.getType()) && i.getCustomerLongId() != null)
                .toList();

        List<InvoiceJpa> allSales = invoiceRepo.findByDateCreationBetweenAndStatut(dayStart, dayEnd, "ANNULEE").stream()
                .filter(i -> "VENTE".equals(i.getType()) && i.getCustomerLongId() != null)
                .toList();

        Map<Long, List<InvoiceJpa>> byCustomer = paidSales.stream()
                .collect(Collectors.groupingBy(InvoiceJpa::getCustomerLongId));

        if (byCustomer.isEmpty()) {
            customerSalesFactRepo.deleteByFactDate(date);
            log.info("No paid customer invoices for {}, customer facts cleared", date);
            return;
        }

        List<String> paidIds = paidSales.stream().map(InvoiceJpa::getId).toList();
        List<InvoiceLineJpa> lines = paidIds.isEmpty() ? List.of() : lineRepo.findByInvoice_IdIn(paidIds);

        Map<String, List<InvoiceLineJpa>> linesByInvoice = lines.stream()
                .filter(l -> l.getInvoiceId() != null)
                .collect(Collectors.groupingBy(InvoiceLineJpa::getInvoiceId));

        LocalDateTime now = LocalDateTime.now();
        customerSalesFactRepo.deleteByFactDate(date);

        int built = 0;
        for (Map.Entry<Long, List<InvoiceJpa>> entry : byCustomer.entrySet()) {
            Long customerId = entry.getKey();
            List<InvoiceJpa> customerPaid = entry.getValue();
            List<InvoiceJpa> customerAll = allSales.stream()
                    .filter(i -> customerId.equals(i.getCustomerLongId()))
                    .toList();

            int totalCount = customerAll.size();
            int paidCount = customerPaid.size();

            BigDecimal revenueTtc = BigDecimal.ZERO;
            BigDecimal revenueHt = BigDecimal.ZERO;
            BigDecimal costHt = BigDecimal.ZERO;
            double qtySold = 0;

            for (InvoiceJpa inv : customerPaid) {
                revenueTtc = revenueTtc.add(BigDecimal.valueOf(safeDouble(inv.getMontantTtc())));
                revenueHt = revenueHt.add(BigDecimal.valueOf(safeDouble(inv.getMontantHt())));

                List<InvoiceLineJpa> invoiceLines = linesByInvoice.getOrDefault(inv.getId(), List.of());
                for (InvoiceLineJpa line : invoiceLines) {
                    if (Boolean.TRUE.equals(line.getHorsStock())) continue;
                    qtySold += safeDouble(line.getQuantite());

                    if (line.getCoutTotalHT() != null) {
                        costHt = costHt.add(line.getCoutTotalHT());
                    }
                }
            }

            BigDecimal grossProfitHt = revenueHt.subtract(costHt);
            BigDecimal avgTicket = paidCount > 0
                    ? revenueTtc.divide(BigDecimal.valueOf(paidCount), SCALE, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;
            double paymentRate = totalCount > 0
                    ? (double) paidCount / totalCount * 100.0
                    : 0.0;

            CustomerDailySalesFactJpa fact = new CustomerDailySalesFactJpa();
            fact.setFactDate(date);
            fact.setCustomer(customerRepo.getReferenceById(customerId));
            fact.setRevenueTtc(revenueTtc.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setRevenueHt(revenueHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setInvoiceCount(totalCount);
            fact.setPaidInvoiceCount(paidCount);
            fact.setQtySold(round(qtySold, SCALE));
            fact.setCostHt(costHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setGrossProfitHt(grossProfitHt.setScale(SCALE, RoundingMode.HALF_UP).doubleValue());
            fact.setAverageTicketTtc(avgTicket.doubleValue());
            fact.setPaymentRate(round(paymentRate, 2));
            fact.setCreatedAt(now);
            fact.setUpdatedAt(now);
            customerSalesFactRepo.save(fact);
            built++;
        }

        log.info("Customer sales facts built for {}: {} customers", date, built);
    }

    private static double round(double value, int scale) {
        return BigDecimal.valueOf(value).setScale(scale, RoundingMode.HALF_UP).doubleValue();
    }

    private static double safeDouble(Double value) {
        return value != null ? value : 0.0;
    }
}

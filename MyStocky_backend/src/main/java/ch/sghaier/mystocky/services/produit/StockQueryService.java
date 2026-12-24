package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

@Service("legacyStockQueryService")
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StockQueryService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 200;
    private static final int LEGACY_MOVEMENTS_LIMIT = 500;

    private final JpaStockMovementRepository jpaStockMovementRepository;
    private final JpaProductRepository jpaProductRepository;
    private final JpaStockLocationRepository jpaStockLocationRepository;
    private final ProduitMapper produitMapper;

    public Page<StockMovementCommand> getMovementsByProduit(String produitId, Pageable pageable) {
        Page<StockMovementJpa> jpaPage = jpaStockMovementRepository.findByProduct_Id(produitId, sanitizePageable(pageable));
        return jpaPage.map(this::toStockMovement);
    }

    public Page<StockMovementCommand> getMovementsByProduit(String produitId, Pageable pageable, String source, String dateFrom, String dateTo) {
        Pageable safePageable = sanitizeRecentMovementsPageable(pageable);
        List<StockMovementJpa> all = fetchFilteredMovements(produitId, source, dateFrom, dateTo);
        return paginate(all, safePageable);
    }

    public Page<StockMovementCommand> getMovementsByLocation(String locationCode, Pageable pageable, String source, String dateFrom, String dateTo) {
        Pageable safePageable = sanitizeRecentMovementsPageable(pageable);
        boolean hasSourceFilter = source != null && !source.isBlank() && !"ALL".equalsIgnoreCase(source.trim());
        LocalDateTime from = parseDateBound(dateFrom, false);
        LocalDateTime to = parseDateBound(dateTo, true);

        if (!hasSourceFilter) {
            // C2 fix: full DB pagination — no in-memory loading
            Page<StockMovementJpa> jpaPage = jpaStockMovementRepository.findByLocationCodePaginated(
                    locationCode, from, to, safePageable);
            return jpaPage.map(this::toStockMovement);
        }

        // Source filter requires in-memory post-filtering; cap fetch to MAX_MOVEMENTS_FOR_LOCATION cap
        int cap = MAX_PAGE_SIZE * 25; // max 5000 rows
        Pageable capPageable = PageRequest.of(0, cap, Sort.by(Sort.Direction.DESC, "timestamp"));
        Page<StockMovementJpa> rawPage = jpaStockMovementRepository.findByLocationCodePaginated(
                locationCode, from, to, capPageable);
        List<StockMovementJpa> filtered = filterBySource(rawPage.getContent(), source.trim());
        return paginate(filtered, safePageable);
    }

    public Page<StockMovementCommand> getRecentMovements(Pageable pageable) {
        Page<StockMovementJpa> jpaPage = jpaStockMovementRepository.findAllByOrderByTimestampDesc(sanitizeRecentMovementsPageable(pageable));
        return jpaPage.map(this::toStockMovement);
    }

    public Page<StockMovementCommand> getRecentMovements(Pageable pageable, String source, String dateFrom, String dateTo) {
        Pageable safePageable = sanitizeRecentMovementsPageable(pageable);
        List<StockMovementJpa> all = fetchFilteredMovements(null, source, dateFrom, dateTo);
        return paginate(all, safePageable);
    }

    public Page<StockMovementCommand> getRecentMovements(Pageable pageable, String source, String dateFrom, String dateTo, String productId) {
        Pageable safePageable = sanitizeRecentMovementsPageable(pageable);
        List<StockMovementJpa> all = fetchFilteredMovements(
                productId != null && productId.isBlank() ? null : productId,
                source, dateFrom, dateTo);
        return paginate(all, safePageable);
    }

    public List<StockMovementCommand> listRecentMovementsForLegacyEndpoint() {
        return getRecentMovements(PageRequest.of(0, LEGACY_MOVEMENTS_LIMIT)).getContent();
    }

    private Pageable sanitizePageable(Pageable pageable) {
        if (pageable == null) {
            return PageRequest.of(0, DEFAULT_PAGE_SIZE, Sort.by(Sort.Direction.DESC, "timestamp"));
        }
        int page = Math.max(0, pageable.getPageNumber());
        int size = Math.max(1, Math.min(pageable.getPageSize(), MAX_PAGE_SIZE));
        Sort sort = pageable.getSort().isSorted()
                ? pageable.getSort()
                : Sort.by(Sort.Direction.DESC, "timestamp");
        return PageRequest.of(page, size, sort);
    }

    private Pageable sanitizeRecentMovementsPageable(Pageable pageable) {
        if (pageable == null) {
            return PageRequest.of(0, DEFAULT_PAGE_SIZE, Sort.by(Sort.Direction.DESC, "timestamp"));
        }
        int page = Math.max(0, pageable.getPageNumber());
        int size = Math.max(1, Math.min(pageable.getPageSize(), MAX_PAGE_SIZE));
        Sort sort = pageable.getSort().isSorted()
                ? pageable.getSort()
                : Sort.by(Sort.Direction.DESC, "timestamp");
        return PageRequest.of(page, size, sort);
    }

    private List<StockMovementJpa> fetchFilteredMovements(String produitId, String source, String dateFrom, String dateTo) {
        LocalDateTime from = parseDateBound(dateFrom, false);
        LocalDateTime to = parseDateBound(dateTo, true);
        List<StockMovementJpa> all;
        if (produitId != null) {
            if (from != null || to != null) {
                all = jpaStockMovementRepository.findByProductAndTimestampBetween(
                        produitId, from != null ? from : LocalDateTime.MIN, to != null ? to : LocalDateTime.MAX);
            } else {
                all = jpaStockMovementRepository.findByProduct_Id(produitId);
            }
        } else {
            if (from != null || to != null) {
                all = jpaStockMovementRepository.findByTimestampBetween(
                        from != null ? from : LocalDateTime.MIN, to != null ? to : LocalDateTime.MAX);
            } else {
                all = jpaStockMovementRepository.findAll();
            }
        }
        if (source != null && !source.isBlank() && !"ALL".equalsIgnoreCase(source.trim())) {
            all = filterBySource(all, source.trim());
        }
        return all;
    }

    private List<StockMovementJpa> filterBySource(List<StockMovementJpa> movements, String source) {
        String normalized = source.replace('-', '_').replace(' ', '_').toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "PURCHASE", "ACHAT" -> movements.stream()
                    .filter(m -> {
                        String type = m.getType();
                        String ft = m.getInvoiceType();
                        String origin = m.getOrigin();
                        return isTypeIn(type, "IN", "INITIALIZATION", "PURCHASE_IN", "STOCK_IN")
                                || "ACHAT".equals(ft)
                                || (origin != null && origin.matches("(?i).*ACHAT|PURCHASE.*"));
                    })
                    .collect(Collectors.toList());
            case "SALE", "VENTE" -> movements.stream()
                    .filter(m -> {
                        String type = m.getType();
                        String ft = m.getInvoiceType();
                        String origin = m.getOrigin();
                        return isTypeIn(type, "OUT", "SALE_OUT", "STOCK_OUT")
                                || "VENTE".equals(ft)
                                || (origin != null && origin.matches("(?i).*VENTE|SALE.*"));
                    })
                    .collect(Collectors.toList());
            case "TRANSFER", "TRANSFERT" -> movements.stream()
                    .filter(m -> isTypeIn(m.getType(), "TRANSFER", "TRANSFER_IN", "TRANSFER_OUT"))
                    .collect(Collectors.toList());
            case "INVOICE", "FACTURE" -> movements.stream()
                    .filter(m -> m.getReferenceId() != null || m.getReferenceNumber() != null)
                    .collect(Collectors.toList());
            case "MANUAL", "MANUEL" -> movements.stream()
                    .filter(m -> m.getReferenceId() == null && m.getReferenceNumber() == null)
                    .collect(Collectors.toList());
            default -> movements;
        };
    }

    private boolean isTypeIn(String type, String... values) {
        if (type == null) return false;
        for (String v : values) {
            if (v.equals(type)) return true;
        }
        return false;
    }

    private <T> Page<StockMovementCommand> paginate(List<StockMovementJpa> all, Pageable pageable) {
        int start = (int) pageable.getOffset();
        if (start >= all.size()) {
            return new PageImpl<>(List.of(), pageable, all.size());
        }
        int end = Math.min(start + pageable.getPageSize(), all.size());
        List<StockMovementCommand> content = all.subList(start, end).stream()
                .map(this::toStockMovement)
                .toList();
        return new PageImpl<>(content, pageable, all.size());
    }

    private StockMovementCommand toStockMovement(StockMovementJpa jpa) {
        StockMovementCommand sm = new StockMovementCommand();
        sm.setId(jpa.getId());
        sm.setProduitId(jpa.getProduct() != null ? jpa.getProduct().getId() : null);
        sm.setSku(jpa.getSku());
        sm.setUnite(jpa.getUnite());
        sm.setUnitCode(jpa.getUnitCode());
        sm.setLocalisationSource(jpa.getLocalisationSource());
        sm.setLocalisationDestination(jpa.getLocalisationDestination());
        sm.setQuantite(jpa.getQuantite() != null ? BigDecimal.valueOf(jpa.getQuantite()) : null);
        sm.setUniteSaisie(jpa.getUniteSaisie());
        sm.setQuantiteSaisie(jpa.getQuantiteSaisie() != null ? BigDecimal.valueOf(jpa.getQuantiteSaisie()) : null);
        sm.setQuantiteConvertie(jpa.getQuantiteConvertie() != null ? BigDecimal.valueOf(jpa.getQuantiteConvertie()) : null);
        sm.setType(parseMovementType(jpa.getType()));
        sm.setOrigin(jpa.getOrigin());
        sm.setOriginType(parseOriginType(jpa.getOriginType()));
        sm.setOriginId(jpa.getOriginId());
        sm.setReferenceId(jpa.getReferenceId());
        sm.setReferenceNumber(jpa.getReferenceNumber());
        sm.setFactureType(jpa.getInvoiceType());
        sm.setFactureNature(jpa.getInvoiceNature());
        sm.setTvaApplicable(jpa.getTvaApplicable());
        sm.setTauxTva(jpa.getTauxTva() != null ? BigDecimal.valueOf(jpa.getTauxTva()) : null);
        sm.setNotes(jpa.getNotes());
        sm.setIdempotencyKey(jpa.getIdempotencyKey());
        sm.setTimestamp(jpa.getTimestamp());
        sm.setUserId(jpa.getUserId());
        return sm;
    }

    private MovementType parseMovementType(String type) {
        if (type == null) return null;
        try {
            return MovementType.valueOf(type);
        } catch (IllegalArgumentException e) {
            return switch (type) {
                case "ENTRY" -> MovementType.IN;
                case "EXIT" -> MovementType.OUT;
                case "INITIALIZATION", "INITIALISATION" -> MovementType.INITIALIZATION;
                default -> null;
            };
        }
    }

    private OriginType parseOriginType(String type) {
        if (type == null) return null;
        try {
            return OriginType.valueOf(type);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private LocalDateTime parseDateBound(String rawValue, boolean endOfDay) {
        if (rawValue == null || rawValue.trim().isBlank()) {
            return null;
        }
        try {
            LocalDate date = LocalDate.parse(rawValue.trim());
            return endOfDay ? date.plusDays(1).atStartOfDay().minusNanos(1) : date.atStartOfDay();
        } catch (Exception ex) {
            throw new IllegalArgumentException("Date filtre mouvement stock invalide : " + rawValue);
        }
    }
}

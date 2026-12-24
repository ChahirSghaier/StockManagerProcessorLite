package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.domain.jparepo.JpaPurchaseOrderRepository;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLine;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLineStatus;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderStatus;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.persistence.PurchaseOrderJpa;
import ch.sghaier.mystocky.procurement.persistence.PurchaseOrderLineJpa;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Component
@Profile("jpa")
@RequiredArgsConstructor
public class JpaPurchaseOrderRepositoryAdapter implements PurchaseOrderRepository {

    private final JpaPurchaseOrderRepository springRepo;

    @Override
    @Transactional
    public void save(PurchaseOrder order) {
        PurchaseOrderJpa entity = springRepo.findById(order.id().toString())
            .orElseGet(PurchaseOrderJpa::new);

        entity.setId(order.id().toString());
        entity.setSupplierId(order.supplierId().toString());
        entity.setLocationCode(order.locationCode());
        entity.setCurrency(order.currency());
        entity.setStatus(order.status().name());
        entity.setCreatedAt(order.createdAt());
        entity.setApprovedAt(order.approvedAt());
        entity.setClosedAt(order.closedAt());
        entity.setCreatedBy(order.createdBy());

        entity.getLines().clear();
        List<PurchaseOrderLineJpa> lineEntities = order.lines().stream()
            .map(this::toEntity)
            .toList();
        lineEntities.forEach(line -> line.setPurchaseOrder(entity));
        entity.getLines().addAll(lineEntities);
        springRepo.save(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public PurchaseOrder findById(PurchaseOrderId id) {
        return springRepo.findById(id.toString())
            .map(this::toDomain)
            .orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PurchaseOrder> findAll() {
        return springRepo.findAll().stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PurchaseOrder> findByStatus(PurchaseOrderStatus status) {
        return springRepo.findByStatus(status.name()).stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<PurchaseOrder> findAll(Pageable pageable, POFilter filter) {
        List<PurchaseOrder> all = springRepo.findAll().stream()
            .map(this::toDomain)
            .filter(po -> matchesStatus(po, filter))
            .filter(po -> matchesSearch(po, filter))
            .toList();

        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), all.size());
        if (start >= all.size()) {
            return new PageImpl<>(List.of(), pageable, all.size());
        }
        return new PageImpl<>(new ArrayList<>(all.subList(start, end)), pageable, all.size());
    }

    private PurchaseOrder toDomain(PurchaseOrderJpa entity) {
        List<PurchaseOrderLine> lines = entity.getLines().stream()
            .map(this::toDomain)
            .toList();
        return PurchaseOrder.reconstruct(
            new PurchaseOrderId(UUID.fromString(entity.getId())),
            new SupplierId(UUID.fromString(entity.getSupplierId())),
            entity.getLocationCode(),
            entity.getCurrency(),
            PurchaseOrderStatus.valueOf(entity.getStatus()),
            entity.getCreatedAt(),
            entity.getApprovedAt(),
            entity.getClosedAt(),
            entity.getCreatedBy(),
            lines
        );
    }

    private PurchaseOrderLine toDomain(PurchaseOrderLineJpa entity) {
        return new PurchaseOrderLine(
            entity.getProductId(),
            entity.getUnit(),
            entity.getOrderedQuantity(),
            entity.getReceivedQuantity(),
            entity.getUnitPriceHT(),
            entity.getDiscountType(),
            entity.getDiscountValue(),
            entity.getDiscountAmount(),
            entity.getGrossHT(),
            entity.getNetHT(),
            Boolean.TRUE.equals(entity.getVatApplicable()),
            entity.getVatRate(),
            entity.getVatAmount(),
            entity.getTotalTTC(),
            PurchaseOrderLineStatus.valueOf(entity.getStatus())
        );
    }

    private PurchaseOrderLineJpa toEntity(PurchaseOrderLine line) {
        PurchaseOrderLineJpa entity = new PurchaseOrderLineJpa();
        entity.setId(UUID.randomUUID().toString());
        entity.setProductId(line.productId());
        entity.setUnit(line.unit());
        entity.setOrderedQuantity(line.orderedQuantity());
        entity.setReceivedQuantity(line.receivedQuantity());
        entity.setStatus(line.status().name());
        entity.setUnitPriceHT(line.unitPriceHT());
        entity.setGrossHT(line.grossHT());
        entity.setDiscountType(line.discountType());
        entity.setDiscountValue(line.discountValue());
        entity.setDiscountAmount(line.discountAmount());
        entity.setNetHT(line.netHT());
        entity.setVatApplicable(line.vatApplicable());
        entity.setVatRate(line.vatRate());
        entity.setVatAmount(line.vatAmount());
        entity.setTotalTTC(line.totalTTC());
        return entity;
    }

    private boolean matchesStatus(PurchaseOrder po, POFilter f) {
        if (f.status() == null || f.status().isBlank()) {
            return true;
        }
        try {
            return po.status() == PurchaseOrderStatus.valueOf(f.status().toUpperCase());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private boolean matchesSearch(PurchaseOrder po, POFilter f) {
        if (f.search() == null || f.search().isBlank()) {
            return true;
        }
        String q = f.search().trim().toLowerCase();
        return po.id().toString().toLowerCase().contains(q)
            || po.supplierId().toString().toLowerCase().contains(q)
            || po.locationCode().toLowerCase().contains(q)
            || po.createdBy().toLowerCase().contains(q)
            || po.status().name().toLowerCase().contains(q);
    }
}

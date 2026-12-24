package ch.sghaier.mystocky.returns.internal.jpa;

import ch.sghaier.mystocky.returns.api.ReturnRepositoryPort;
import ch.sghaier.mystocky.returns.domain.ReturnDirection;
import ch.sghaier.mystocky.returns.domain.ReturnOrder;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.domain.ReturnOrderStatus;
import ch.sghaier.mystocky.returns.internal.ReturnFilter;
import ch.sghaier.mystocky.returns.persistence.JpaReturnOrderRepository;
import ch.sghaier.mystocky.returns.persistence.ReturnOrderLineJpa;
import ch.sghaier.mystocky.returns.persistence.ReturnOrderJpa;
import ch.sghaier.mystocky.shared.persistence.InstantTextCodec;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("jpa")
public class JpaReturnRepositoryAdapter implements ReturnRepositoryPort {
    private final JpaReturnOrderRepository repository;
    private final InstantTextCodec instantCodec;

    public JpaReturnRepositoryAdapter(JpaReturnOrderRepository repository, InstantTextCodec instantCodec) {
        this.repository = repository;
        this.instantCodec = instantCodec;
    }

    @Override
    @Transactional
    public void save(ReturnOrder order) {
        ReturnOrderJpa entity = repository.findById(order.id().toString()).orElseGet(ReturnOrderJpa::new);
        entity.setId(order.id().toString());
        entity.setStatus(order.status().name());
        entity.setDirection(order.direction().name());
        entity.setLocationCode(order.locationCode());
        entity.setCreatedAt(instantCodec.write(order.createdAt()));
        entity.setCompletedAt(instantCodec.write(order.completedAt()));
        entity.setCreatedBy(order.createdBy());
        entity.getLines().clear();
        int lineOrder = 0;
        for (ReturnOrderLine line : order.lines()) {
            ReturnOrderLineJpa lineEntity = new ReturnOrderLineJpa();
            lineEntity.setId(java.util.UUID.randomUUID().toString());
            lineEntity.setReturnOrder(entity);
            lineEntity.setLineOrder(lineOrder++);
            lineEntity.setProductId(line.productId());
            lineEntity.setUnit(line.unit());
            lineEntity.setQuantity(line.quantity());
            lineEntity.setOriginalMovementId(line.originalMovementId());
            lineEntity.setSourceInvoiceReturnId(line.sourceInvoiceReturnId());
            lineEntity.setReason(line.reason());
            entity.getLines().add(lineEntity);
        }
        repository.save(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public ReturnOrder findById(ReturnOrderId id) {
        return repository.findById(id.toString()).map(this::toDomain).orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ReturnOrder> findAll() {
        return repository.findAll().stream().map(this::toDomain).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ReturnOrder> findAll(Pageable pageable, ReturnFilter filter) {
        ReturnFilter criteria = filter != null ? filter : ReturnFilter.empty();
        Specification<ReturnOrderJpa> specification = Specification.where(null);

        if (hasText(criteria.status())) {
            ReturnOrderStatus status = parseStatus(criteria.status());
            if (status == null) return Page.empty(pageable);
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.name()));
        }
        if (hasText(criteria.returnDirection())) {
            ReturnDirection direction = parseDirection(criteria.returnDirection());
            if (direction == null) return Page.empty(pageable);
            specification = specification.and((root, query, cb) -> cb.equal(root.get("direction"), direction.name()));
        }
        if (hasText(criteria.locationCode())) {
            String location = criteria.locationCode().trim().toLowerCase();
            specification = specification.and((root, query, cb) ->
                cb.equal(cb.lower(root.get("locationCode")), location));
        }
        if (hasText(criteria.dateFrom())) {
            String from = instantCodec.write(Instant.parse(criteria.dateFrom().trim()));
            specification = specification.and((root, query, cb) ->
                cb.greaterThanOrEqualTo(root.get("createdAt"), from));
        }
        if (hasText(criteria.dateTo())) {
            String to = instantCodec.write(Instant.parse(criteria.dateTo().trim()));
            specification = specification.and((root, query, cb) ->
                cb.lessThanOrEqualTo(root.get("createdAt"), to));
        }
        if (hasText(criteria.search())) {
            String pattern = "%" + criteria.search().trim().toLowerCase() + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("id")), pattern),
                cb.like(cb.lower(root.get("createdBy")), pattern),
                cb.like(cb.lower(root.get("locationCode")), pattern),
                cb.like(cb.lower(root.get("status")), pattern),
                cb.like(cb.lower(root.get("direction")), pattern)
            ));
        }

        return repository.findAll(specification, pageable).map(this::toDomain);
    }

    private ReturnOrder toDomain(ReturnOrderJpa entity) {
        return ReturnOrder.reconstruct(
            ReturnOrderId.fromString(entity.getId()),
            ReturnOrderStatus.valueOf(entity.getStatus()),
            ReturnDirection.valueOf(entity.getDirection()),
            entity.getLocationCode(), instantCodec.read(entity.getCreatedAt()), instantCodec.read(entity.getCompletedAt()),
            entity.getCreatedBy(), entity.getLines().stream()
                .map(line -> new ReturnOrderLine(line.getProductId(), line.getUnit(), line.getQuantity(),
                    line.getOriginalMovementId(), line.getReason(), line.getSourceInvoiceReturnId()))
                .toList()
        );
    }

    private static ReturnOrderStatus parseStatus(String value) {
        try { return ReturnOrderStatus.valueOf(value.trim().toUpperCase()); }
        catch (IllegalArgumentException e) { return null; }
    }

    private static ReturnDirection parseDirection(String value) {
        try { return ReturnDirection.valueOf(value.trim().toUpperCase()); }
        catch (IllegalArgumentException e) { return null; }
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}

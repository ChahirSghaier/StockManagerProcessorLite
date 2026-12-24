package ch.sghaier.mystocky.transfer.internal.jpa;

import ch.sghaier.mystocky.shared.persistence.InstantTextCodec;
import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import ch.sghaier.mystocky.transfer.domain.TransferOrderLine;
import ch.sghaier.mystocky.transfer.domain.TransferOrderStatus;
import ch.sghaier.mystocky.transfer.internal.TransferFilter;
import ch.sghaier.mystocky.transfer.internal.TransferOrderRepository;
import ch.sghaier.mystocky.transfer.persistence.JpaTransferOrderRepository;
import ch.sghaier.mystocky.transfer.persistence.TransferOrderLineJpa;
import ch.sghaier.mystocky.transfer.persistence.TransferOrderJpa;
import java.time.Instant;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("jpa")
public class JpaTransferOrderRepositoryAdapter implements TransferOrderRepository {
    private final JpaTransferOrderRepository repository;
    private final InstantTextCodec instantCodec;

    public JpaTransferOrderRepositoryAdapter(JpaTransferOrderRepository repository, InstantTextCodec instantCodec) {
        this.repository = repository;
        this.instantCodec = instantCodec;
    }

    @Override
    @Transactional
    public void save(TransferOrder transfer) {
        TransferOrderJpa entity = repository.findById(transfer.id().toString()).orElseGet(TransferOrderJpa::new);
        entity.setId(transfer.id().toString());
        entity.setSourceLocationCode(transfer.sourceLocationCode());
        entity.setDestinationLocationCode(transfer.destinationLocationCode());
        entity.setStatus(transfer.status().name());
        entity.setCreatedAt(instantCodec.write(transfer.createdAt()));
        entity.setExecutedAt(instantCodec.write(transfer.executedAt()));
        entity.setCreatedBy(transfer.createdBy());
        entity.getLines().clear();
        int lineOrder = 0;
        for (TransferOrderLine line : transfer.lines()) {
            TransferOrderLineJpa lineEntity = new TransferOrderLineJpa();
            lineEntity.setId(java.util.UUID.randomUUID().toString());
            lineEntity.setTransferOrder(entity);
            lineEntity.setLineOrder(lineOrder++);
            lineEntity.setProductId(line.productId());
            lineEntity.setUnit(line.unit());
            lineEntity.setQuantity(line.quantity());
            entity.getLines().add(lineEntity);
        }
        repository.save(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public TransferOrder findById(TransferOrderId id) {
        return repository.findById(id.toString()).map(this::toDomain).orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<TransferOrder> findAll() {
        return repository.findAll().stream().map(this::toDomain).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<TransferOrder> findAll(Pageable pageable, TransferFilter filter) {
        TransferFilter criteria = filter != null ? filter : TransferFilter.empty();
        Specification<TransferOrderJpa> specification = Specification.where(null);

        if (hasText(criteria.status())) {
            TransferOrderStatus status = parseStatus(criteria.status());
            if (status == null) return Page.empty(pageable);
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.name()));
        }
        if (hasText(criteria.sourceLocation())) {
            String source = criteria.sourceLocation().trim().toLowerCase();
            specification = specification.and((root, query, cb) ->
                cb.equal(cb.lower(root.get("sourceLocationCode")), source));
        }
        if (hasText(criteria.destinationLocation())) {
            String destination = criteria.destinationLocation().trim().toLowerCase();
            specification = specification.and((root, query, cb) ->
                cb.equal(cb.lower(root.get("destinationLocationCode")), destination));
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
                cb.like(cb.lower(root.get("sourceLocationCode")), pattern),
                cb.like(cb.lower(root.get("destinationLocationCode")), pattern),
                cb.like(cb.lower(root.get("createdBy")), pattern),
                cb.like(cb.lower(root.get("status")), pattern)
            ));
        }

        return repository.findAll(specification, pageable).map(this::toDomain);
    }

    private TransferOrder toDomain(TransferOrderJpa entity) {
        return TransferOrder.reconstruct(
            TransferOrderId.fromString(entity.getId()), entity.getSourceLocationCode(),
            entity.getDestinationLocationCode(), TransferOrderStatus.valueOf(entity.getStatus()),
            instantCodec.read(entity.getCreatedAt()), instantCodec.read(entity.getExecutedAt()), entity.getCreatedBy(),
            entity.getLines().stream()
                .map(line -> new TransferOrderLine(line.getProductId(), line.getUnit(), line.getQuantity()))
                .toList()
        );
    }

    private static TransferOrderStatus parseStatus(String value) {
        try { return TransferOrderStatus.valueOf(value.trim().toUpperCase()); }
        catch (IllegalArgumentException e) { return null; }
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}

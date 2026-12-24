package ch.sghaier.mystocky.sales.internal.jpa;

import ch.sghaier.mystocky.sales.domain.SalesOrder;
import ch.sghaier.mystocky.sales.domain.SalesOrderId;
import ch.sghaier.mystocky.sales.domain.SalesOrderLine;
import ch.sghaier.mystocky.sales.domain.SalesOrderStatus;
import ch.sghaier.mystocky.sales.internal.SalesOrderRepository;
import ch.sghaier.mystocky.sales.persistence.SalesOrderLineJpa;
import ch.sghaier.mystocky.sales.persistence.JpaSalesOrderRepository;
import ch.sghaier.mystocky.sales.persistence.SalesOrderJpa;
import ch.sghaier.mystocky.shared.persistence.InstantTextCodec;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("jpa")
public class JpaSalesOrderRepositoryAdapter implements SalesOrderRepository {
    private final JpaSalesOrderRepository repository;
    private final InstantTextCodec instantCodec;

    public JpaSalesOrderRepositoryAdapter(JpaSalesOrderRepository repository, InstantTextCodec instantCodec) {
        this.repository = repository;
        this.instantCodec = instantCodec;
    }

    @Override
    @Transactional
    public void save(SalesOrder order) {
        SalesOrderJpa entity = repository.findById(order.id().toString()).orElseGet(SalesOrderJpa::new);
        entity.setId(order.id().toString());
        entity.setStatus(order.status().name());
        entity.setCreatedAt(instantCodec.write(order.createdAt()));
        entity.setFulfilledAt(instantCodec.write(order.fulfilledAt()));
        entity.setCreatedBy(order.createdBy());
        entity.getLines().clear();
        int lineOrder = 0;
        for (SalesOrderLine line : order.lines()) {
            SalesOrderLineJpa lineEntity = new SalesOrderLineJpa();
            lineEntity.setId(java.util.UUID.randomUUID().toString());
            lineEntity.setSalesOrder(entity);
            lineEntity.setLineOrder(lineOrder++);
            lineEntity.setProductId(line.productId());
            lineEntity.setUnit(line.unit());
            lineEntity.setQuantity(line.quantity());
            lineEntity.setReservationId(line.reservationId());
            lineEntity.setFulfilled(line.fulfilled());
            entity.getLines().add(lineEntity);
        }
        repository.save(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public SalesOrder findById(SalesOrderId id) {
        return repository.findById(id.toString()).map(this::toDomain).orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<SalesOrder> findAll() {
        return repository.findAll().stream().map(this::toDomain).toList();
    }

    private SalesOrder toDomain(SalesOrderJpa entity) {
        return SalesOrder.reconstruct(
            SalesOrderId.fromString(entity.getId()), SalesOrderStatus.valueOf(entity.getStatus()),
            instantCodec.read(entity.getCreatedAt()), instantCodec.read(entity.getFulfilledAt()), entity.getCreatedBy(),
            entity.getLines().stream()
                .map(line -> new SalesOrderLine(line.getProductId(), line.getUnit(), line.getQuantity(),
                    line.getReservationId(), line.isFulfilled()))
                .toList()
        );
    }
}

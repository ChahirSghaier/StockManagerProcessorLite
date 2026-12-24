package ch.sghaier.mystocky.inventory.internal.jpa;

import ch.sghaier.mystocky.domain.entity.InventorySequenceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInventorySequenceRepository;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySequenceGenerator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class JpaInventorySequenceGenerator implements InventorySequenceGenerator {

    private static final String SESSION_SEQUENCE_ID = "inventory_session";

    private final JpaInventorySequenceRepository repository;

    @Override
    @Transactional
    public String nextSessionNumber() {
        InventorySequenceJpa seq = repository.findById(SESSION_SEQUENCE_ID)
            .orElseGet(() -> new InventorySequenceJpa(SESSION_SEQUENCE_ID, 0L));
        long next = seq.getLastValue() + 1;
        seq.setLastValue(next);
        seq.setUpdatedAt(java.time.Instant.now());
        repository.save(seq);
        return "INV-" + java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd"))
            + "-" + String.format("%06d", next);
    }
}

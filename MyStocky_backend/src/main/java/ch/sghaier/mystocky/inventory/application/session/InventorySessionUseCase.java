package ch.sghaier.mystocky.inventory.application.session;

import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.inventory.api.InventorySessionDisplayPort;
import ch.sghaier.mystocky.inventory.domain.session.InventorySession;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionFactory;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLine;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySessionRepository;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySnapshotProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

@Service
public class InventorySessionUseCase {
    private final InventorySessionFactory sessionFactory;
    private final InventorySessionRepository sessionRepository;
    private final InventorySnapshotProvider snapshotProvider;
    private final InventorySessionDisplayPort displayPort;

    public InventorySessionUseCase(
            InventorySessionFactory sessionFactory,
            InventorySessionRepository sessionRepository,
            InventorySnapshotProvider snapshotProvider,
            InventorySessionDisplayPort displayPort) {
        this.sessionFactory = sessionFactory;
        this.sessionRepository = sessionRepository;
        this.snapshotProvider = snapshotProvider;
        this.displayPort = displayPort;
    }

    @Transactional
    public InventorySessionView create(CreateInventorySessionCommand command) {
        InventorySession session = sessionFactory.createDraft(
                command.scope(), command.scopeLocationCode(), command.createdBy(), command.notes());
        sessionRepository.save(session);
        return view(session);
    }

    @Transactional
    public InventorySessionView open(String id) {
        InventorySession session = requireSession(InventorySessionId.fromString(id));
        session.open();
        sessionRepository.save(session);
        return view(session);
    }

    @Transactional
    public InventorySessionView recordCount(RecordInventoryCountCommand command) {
        InventorySessionId sessionId = InventorySessionId.fromString(command.sessionId());
        InventorySession session = requireSession(sessionId);
        InventorySessionLine line = session.getLines().stream()
                .filter(item -> command.productId().equals(item.getProductId())
                        && command.unit().equals(item.getUnit()))
                .reduce((first, second) -> second)
                .orElse(null);

        if (line == null) {
            BigDecimal expected = snapshotProvider.snapshot(session.getScope(), session.getScopeLocationCode()).stream()
                    .filter(snapshot -> command.productId().equals(snapshot.productId())
                            && command.unit().equals(snapshot.unit()))
                    .map(snapshot -> BigDecimal.valueOf(snapshot.currentQuantity().doubleValue()))
                    .findFirst()
                    .orElse(BigDecimal.ZERO);
            session.addLine(command.productId(), session.getScopeLocationCode(), command.unit(), expected);
            line = session.getLines().get(session.getLines().size() - 1);
        }

        session.recordCount(line.getId(), command.countedQuantity(), "inventory_count", "system");
        sessionRepository.save(session);
        return view(session);
    }

    @Transactional
    public InventorySessionView submit(String id) {
        InventorySession session = requireSession(InventorySessionId.fromString(id));
        session.submit();
        sessionRepository.save(session);
        return view(session);
    }

    @Transactional
    public InventorySessionView approve(String id) {
        InventorySession session = requireSession(InventorySessionId.fromString(id));
        session.approve();
        sessionRepository.save(session);
        return view(session);
    }

    @Transactional
    public InventorySessionView cancel(String id, String reason) {
        InventorySessionId sessionId = InventorySessionId.fromString(id);
        InventorySession session = requireSession(sessionId);
        session.cancel(reason);
        sessionRepository.save(session);
        return view(session);
    }

    @Transactional(readOnly = true)
    public InventorySessionView get(String id) {
        return view(requireSession(InventorySessionId.fromString(id)));
    }

    @Transactional(readOnly = true)
    public InventorySessionPageView list(int page, int pageSize) {
        List<InventorySession> sessions = sessionRepository.findAll(page, pageSize);
        long total = sessionRepository.count();
        int totalPages = (int) Math.ceil((double) total / pageSize);
        List<InventorySessionView> content = sessions.stream().map(this::view).toList();
        return new InventorySessionPageView(content, page, pageSize, total, totalPages,
                page < totalPages - 1, page > 0);
    }

    private InventorySessionView view(InventorySession session) {
        Set<String> productIds = session.getLines().stream()
                .map(InventorySessionLine::getProductId)
                .filter(id -> id != null && !id.isBlank())
                .collect(java.util.stream.Collectors.toSet());
        InventorySessionDisplayPort.InventorySessionDisplayData displayData =
                displayPort.load(session.getCreatedBy(), productIds);
        return InventorySessionView.from(session, displayData);
    }

    private InventorySession requireSession(InventorySessionId id) {
        return sessionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Session not found: " + id));
    }
}

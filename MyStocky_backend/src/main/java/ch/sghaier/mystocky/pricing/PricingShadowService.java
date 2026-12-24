package ch.sghaier.mystocky.pricing;

import ch.sghaier.mystocky.domain.entity.PricingAuditLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPricingAuditLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class PricingShadowService {

    private final PricingDecisionEngine engine;
    private final PricingComparator comparator;
    private final JpaPricingAuditLogRepository auditLogRepo;
    private final JpaProductRepository productRepository;
    private final ObjectMapper objectMapper;

    public PricingDecision audit(PricingLine line, PricingContext context, BigDecimal actualUnitPrice) {
        PricingDecision decision = engine.compute(line, context);
        persist(line, context, decision, actualUnitPrice);
        return decision;
    }

    private void persist(PricingLine line, PricingContext context,
                         PricingDecision decision, BigDecimal actualUnitPrice) {
        try {
            PricingComparator.ComparisonResult cmp = comparator.compare(actualUnitPrice, decision);
            PricingAuditLogJpa auditLog = new PricingAuditLogJpa();
            auditLog.setId(UUID.randomUUID().toString());

            auditLog.setTraceId(decision.getId());
            auditLog.setInvoiceId(line.getInvoiceId());
            auditLog.setLineId(line.getId());
            auditLog.setProduct(productRepository.getReferenceById(line.getProductId()));
            auditLog.setServiceCode(line.getServiceCode());
            auditLog.setLineType(line.getType() != null ? line.getType().name() : null);
            auditLog.setActualUnitPrice(doubleValue(actualUnitPrice));
            auditLog.setComputedUnitPrice(doubleValue(decision.getUnitPrice()));
            auditLog.setActualTotal(doubleValue(actualUnitPrice.multiply(line.getQuantity())));
            auditLog.setComputedTotal(doubleValue(decision.getTotal()));
            auditLog.setPricingSource(decision.getSource() != null ? decision.getSource().name() : null);
            auditLog.setRuleCode(decision.getRuleCode());
            auditLog.setInputContext(toJson(decision.getContext()));
            auditLog.setDivergent(cmp.divergent());
            double unitPriceL2 = doubleValue(decision.getUnitPrice());
            double drift = doubleValue(actualUnitPrice.subtract(decision.getUnitPrice()));
            auditLog.setDriftAmount(drift);
            auditLog.setDriftPercent(unitPriceL2 > 0 ? (drift / unitPriceL2) * 100.0 : 0.0);
            auditLog.setDiscountType(line.getDiscountType());
            auditLog.setDiscountValue(doubleValue(line.getDiscountValue()));
            auditLog.setDiscountAmount(doubleValue(decision.getDiscountAmount()));
            auditLog.setDivergenceReason(cmp.reason());
            auditLog.setStageTrace(toJson(decision.getStageTrace()));
            auditLog.setEngineVersion(DefaultPricingDecisionEngine.VERSION);
            auditLog.setComputedAt(LocalDateTime.now());

            auditLogRepo.save(auditLog);

            if (cmp.divergent()) {
                log.warn("Pricing divergence detected: {}", cmp.reason());
            }
        } catch (Exception e) {
            log.error("Failed to persist pricing audit log", e);
        }
    }

    private static Double doubleValue(BigDecimal v) {
        return v != null ? v.doubleValue() : 0.0;
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }
}

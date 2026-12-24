package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.PaymentRequestJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPaymentRequestRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class IdempotencyService {

    private final JpaPaymentRequestRepository paymentRequestRepository;
    private final JpaInvoiceRepository jpaInvoiceRepository;
    private final ObjectMapper objectMapper;

    @Transactional
    public Optional<String> getCachedResponse(String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return Optional.empty();
        }
        return paymentRequestRepository.findByIdempotencyKey(idempotencyKey)
                .filter(r -> "PROCESSED".equals(r.getStatus()))
                .map(PaymentRequestJpa::getResponsePayload);
    }

    @Transactional
    public PaymentRequestJpa createPending(String idempotencyKey, String invoiceId, Object request) {
        PaymentRequestJpa pr = new PaymentRequestJpa();
        pr.setId(UUID.randomUUID().toString());
        pr.setIdempotencyKey(idempotencyKey);
        pr.setInvoice(jpaInvoiceRepository.getReferenceById(invoiceId));
        pr.setStatus("PENDING");
        pr.setCreatedAt(LocalDateTime.now());
        try {
            pr.setRequestPayload(objectMapper.writeValueAsString(request));
        } catch (JsonProcessingException e) {
            pr.setRequestPayload("{}");
        }
        return paymentRequestRepository.save(pr);
    }

    @Transactional
    public void markProcessed(String idempotencyKey, Object response) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return;
        }
        paymentRequestRepository.findByIdempotencyKey(idempotencyKey).ifPresent(pr -> {
            pr.setStatus("PROCESSED");
            pr.setProcessedAt(LocalDateTime.now());
            try {
                pr.setResponsePayload(objectMapper.writeValueAsString(response));
            } catch (JsonProcessingException e) {
                pr.setResponsePayload("{}");
            }
            paymentRequestRepository.save(pr);
        });
    }
}

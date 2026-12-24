package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.InvoiceSequenceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceSequenceRepository;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class FactureNumberingService {

    private static final int MAX_INVOICE_NUMBER_LENGTH = 64;
    private static final Pattern INVOICE_NUMBER_PATTERN = Pattern.compile("^[A-Z0-9][A-Z0-9._/-]{0,63}$");

    private final JpaInvoiceSequenceRepository sequenceRepository;

    @Value("${mystocky.facture.numbering.mode:legacy}")
    private String numberingMode;

    @Value("${mystocky.facture.numbering.sequence-width:6}")
    private int sequenceWidth;

    @Value("${mystocky.facture.numbering.prefix.achat:ACH}")
    private String achatPrefix;

    @Value("${mystocky.facture.numbering.prefix.vente:VTE}")
    private String ventePrefix;

    @Value("${mystocky.facture.numbering.prefix.paiement:PAY}")
    private String paiementPrefix;

    public String resolveNumeroFactureForCreate(CreateFactureRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Requete facture obligatoire");
        }

        return resolveNumeroFactureForCreate(request.getTypeFacture(), request.getDateEmission(), request.getNumeroFacture());
    }

    public String resolveNumeroFactureForCreate(TypeFacture type, LocalDate date, String requestedNumber) {

        if (isStrictMode()) {
            return generateSequentialNumero(type, date);
        }

        return normalizeAndValidateProvidedNumber(requestedNumber);
    }

    public String resolveNumeroFactureForUpdate(CreateFactureRequest request, Facture existingFacture) {
        return resolveNumeroFactureForUpdate(
                existingFacture,
                request != null ? request.getTypeFacture() : null,
                request != null ? request.getDateEmission() : null,
                request != null ? request.getNumeroFacture() : null
        );
    }

    public String resolveNumeroFactureForUpdate(
            Facture existingFacture,
            TypeFacture requestedType,
            LocalDate requestedDate,
            String requestedNumber
    ) {
        if (isStrictMode()) {
            String existingNumero = existingFacture != null ? existingFacture.getNumeroFacture() : null;
            if (hasText(existingNumero)) {
                return normalizeAndValidateProvidedNumber(existingNumero);
            }

            TypeFacture type = existingFacture != null && existingFacture.getType() != null
                    ? existingFacture.getType()
                    : requestedType;

            LocalDate date = requestedDate != null
                    ? requestedDate
                    : (existingFacture != null ? existingFacture.getDateEmission() : null);

            return generateSequentialNumero(type, date);
        }

        return normalizeAndValidateProvidedNumber(requestedNumber);
    }

    public String normalizeAndValidateProvidedNumber(String numeroFacture) {
        if (!hasText(numeroFacture)) {
            throw new IllegalArgumentException("Numero facture obligatoire");
        }

        String normalized = numeroFacture.trim().toUpperCase(Locale.ROOT);
        if (normalized.length() > MAX_INVOICE_NUMBER_LENGTH) {
            throw new IllegalArgumentException("Numero facture trop long (max " + MAX_INVOICE_NUMBER_LENGTH + " caracteres)");
        }

        if (!INVOICE_NUMBER_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException("Numero facture invalide: utiliser lettres/chiffres et caracteres . _ / -");
        }

        return normalized;
    }

    public boolean isStrictMode() {
        return "strict".equalsIgnoreCase(String.valueOf(numberingMode).trim());
    }

    private String generateSequentialNumero(TypeFacture typeFacture, LocalDate dateEmission) {
        if (typeFacture == null) {
            throw new IllegalArgumentException("Type facture obligatoire pour la generation du numero");
        }

        LocalDate effectiveDate = dateEmission == null ? LocalDate.now() : dateEmission;
        int year = effectiveDate.getYear();
        String prefix = resolvePrefix(typeFacture);
        String sequenceId = typeFacture.name() + "-" + year;

        long value = nextSequenceValue(sequenceId);
        int safeWidth = Math.max(1, sequenceWidth);
        String formattedSeq = String.format(Locale.ROOT, "%0" + safeWidth + "d", value);

        return prefix + "-" + year + "-" + formattedSeq;
    }

    @Transactional
    protected long nextSequenceValue(String sequenceId) {
        InvoiceSequenceJpa seq = sequenceRepository.findById(sequenceId)
                .orElseGet(() -> {
                    InvoiceSequenceJpa newSeq = new InvoiceSequenceJpa(sequenceId, 0L, LocalDateTime.now());
                    return sequenceRepository.save(newSeq);
                });

        long nextVal = (seq.getLastValue() == null || seq.getLastValue() < 0L) ? 1L : seq.getLastValue() + 1L;
        seq.setLastValue(nextVal);
        seq.setUpdatedAt(LocalDateTime.now());
        sequenceRepository.save(seq);
        return nextVal;
    }

    private String resolvePrefix(TypeFacture typeFacture) {
        String candidate;
        if (TypeFacture.ACHAT.equals(typeFacture)) {
            candidate = achatPrefix;
        } else if (TypeFacture.VENTE.equals(typeFacture)) {
            candidate = ventePrefix;
        } else {
            candidate = paiementPrefix;
        }

        String sanitized = String.valueOf(candidate)
                .trim()
                .toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9]", "");

        if (sanitized.isEmpty()) {
            return typeFacture.name();
        }

        return sanitized;
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
}

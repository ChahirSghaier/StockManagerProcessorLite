package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.InvoiceSequenceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceSequenceRepository;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FactureNumberingServiceTest {

    @Mock
    private JpaInvoiceSequenceRepository sequenceRepository;

    @InjectMocks
    private FactureNumberingService service;

    @BeforeEach
    void setup() {
        ReflectionTestUtils.setField(service, "numberingMode", "legacy");
        ReflectionTestUtils.setField(service, "sequenceWidth", 6);
        ReflectionTestUtils.setField(service, "achatPrefix", "ACH");
        ReflectionTestUtils.setField(service, "ventePrefix", "VTE");
        ReflectionTestUtils.setField(service, "paiementPrefix", "PAY");
    }

    @Test
    void resolveNumeroFactureForCreateLegacyShouldNormalizeProvidedNumber() {
        CreateFactureRequest request = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture(" fac-001/a ")
                .dateEmission(LocalDate.of(2026, 3, 4))
                .build();

        String numero = service.resolveNumeroFactureForCreate(request);

        assertEquals("FAC-001/A", numero);
        verifyNoInteractions(sequenceRepository);
    }

    @Test
    void resolveNumeroFactureForCreateStrictShouldGenerateSequenceByTypeAndYear() {
        ReflectionTestUtils.setField(service, "numberingMode", "strict");
        ReflectionTestUtils.setField(service, "sequenceWidth", 4);

        InvoiceSequenceJpa existing = new InvoiceSequenceJpa("ACHAT-2026", 12L, null);
        when(sequenceRepository.findById("ACHAT-2026")).thenReturn(Optional.of(existing));
        when(sequenceRepository.save(any(InvoiceSequenceJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CreateFactureRequest request = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture("IGNORED")
                .dateEmission(LocalDate.of(2026, 1, 10))
                .build();

        String numero = service.resolveNumeroFactureForCreate(request);

        assertEquals("ACH-2026-0013", numero);
    }

    @Test
    void resolveNumeroFactureForUpdateStrictShouldKeepExistingInvoiceNumber() {
        ReflectionTestUtils.setField(service, "numberingMode", "strict");

        Facture existing = Facture.builder()
                .numeroFacture("vte-2026-000010")
                .type(TypeFacture.VENTE)
                .dateEmission(LocalDate.of(2026, 2, 15))
                .build();

        CreateFactureRequest request = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture("new-number")
                .dateEmission(LocalDate.of(2026, 2, 20))
                .build();

        String numero = service.resolveNumeroFactureForUpdate(request, existing);

        assertEquals("VTE-2026-000010", numero);
        verifyNoInteractions(sequenceRepository);
    }

    @Test
    void normalizeAndValidateProvidedNumberShouldRejectInvalidCharacters() {
        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> service.normalizeAndValidateProvidedNumber("FAC#2026")
        );

        assertEquals("Numero facture invalide: utiliser lettres/chiffres et caracteres . _ / -", ex.getMessage());
    }
}

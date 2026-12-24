package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest
class ApplyGlobalDiscountJpaIntegrationTest {
    @Autowired
    private FactureRepository invoices;
    @Autowired
    private ApplyGlobalDiscountUseCase useCase;

    @MockBean
    private ReceivingLocationPort receivingLocationPort;

    private String invoiceId;

    @AfterEach
    void removeFixture() {
        if (invoiceId != null) {
            invoices.findById(invoiceId).ifPresent(invoices::delete);
        }
    }

    @Test
    void discountUseCasePersistsAndReadsBackThroughJpaAdapter() {
        invoiceId = "DISCOUNT-" + UUID.randomUUID();
        Facture initial = Facture.builder()
                .id(invoiceId)
                .type(TypeFacture.VENTE)
                .nature(FactureNature.AUTRE)
                .numeroFacture(invoiceId)
                .dateEmission(LocalDate.now())
                .statut(FactureStatus.EN_ATTENTE)
                .montantHT(new BigDecimal("84.034"))
                .tva(new BigDecimal("15.966"))
                .montantTTC(new BigDecimal("100.000"))
                .remiseGlobale(BigDecimal.ZERO)
                .montantPaye(BigDecimal.ZERO)
                .build();
        invoices.save(initial);

        useCase.execute(new ApplyGlobalDiscountCommand(invoiceId, new BigDecimal("5.000"), "integration-user"));

        Facture reloaded = invoices.findById(invoiceId).orElseThrow();
        assertEquals(new BigDecimal("5.000"), reloaded.getRemiseGlobale());
        assertEquals(new BigDecimal("100.000"), reloaded.getMontantTTC());
        assertEquals(new BigDecimal("95.000"), reloaded.netAEncaisser());
    }
}

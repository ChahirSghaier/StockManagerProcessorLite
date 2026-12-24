package ch.sghaier.mystocky.mappers;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.entities.facture.AppliedTaxLine;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.NouveauProduitFacture;
import ch.sghaier.mystocky.entities.facture.TaxTreatment;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class InvoiceMapperLineIdentityTest {
    private final InvoiceMapper mapper = new InvoiceMapper();

    @Test
    void mapsPersistentJpaIdToDomain() {
        InvoiceLineJpa persisted = new InvoiceLineJpa();
        persisted.setId(42L);

        List<LigneFacture> mapped = mapper.toLigneFactures("invoice-1", List.of(persisted));

        assertEquals(42L, mapped.get(0).getId());
    }

    @Test
    void mapsExistingDomainIdToJpa() {
        LigneFacture line = LigneFacture.builder().id(43L).build();

        List<InvoiceLineJpa> mapped = mapper.toLineJpas(new InvoiceJpa(), List.of(line));

        assertEquals(43L, mapped.get(0).getId());
    }

    @Test
    void leavesJpaIdNullForNewDomainLine() {
        LigneFacture line = LigneFacture.builder().produitId("product-1").build();

        List<InvoiceLineJpa> mapped = mapper.toLineJpas(new InvoiceJpa(), List.of(line));

        assertNull(mapped.get(0).getId());
    }

    @Test
    void persistentIdDoesNotChangeExistingLineEquality() {
        LigneFacture first = LigneFacture.builder().produitId("product-1").id(1L).build();
        LigneFacture second = LigneFacture.builder().produitId("product-1").id(2L).build();

        assertEquals(first, second);
        assertEquals(first.hashCode(), second.hashCode());
    }

    @Test
    void keepsPreIdentityAllArgumentsConstructorAvailable() throws NoSuchMethodException {
        Class<?>[] previousSignature = {
                String.class, String.class, String.class, Double.class, String.class,
                Double.class, String.class, String.class, String.class,
                BigDecimal.class, BigDecimal.class, String.class, Boolean.class,
                BigDecimal.class, Boolean.class, String.class, String.class,
                BigDecimal.class, TaxTreatment.class, Boolean.class, AppliedTaxLine.class,
                NouveauProduitFacture.class, Boolean.class, BigDecimal.class,
                BigDecimal.class, BigDecimal.class, BigDecimal.class, BigDecimal.class,
                BigDecimal.class, BigDecimal.class, BigDecimal.class, Double.class
        };

        assertNotNull(LigneFacture.class.getConstructor(previousSignature));
    }

    @Test
    void persistentIdRemainsInternalUntilRestContractIsChanged() throws Exception {
        LigneFacture line = LigneFacture.builder().id(44L).build();

        String json = new ObjectMapper().writeValueAsString(line);

        assertFalse(json.contains("\"id\""));
        assertTrue(json.contains("\"produitId\""));
    }
}

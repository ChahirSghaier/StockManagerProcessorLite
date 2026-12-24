package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockPort;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VenteProcessorTest {

    @Mock
    private InvoiceStockPort invoiceStockPort;
    @Mock
    private InvoiceTraceabilityService invoiceTraceabilityService;
    @Mock
    private SalesStockLocationResolver salesStockLocationResolver;
    @Mock
    private JpaStockLocationRepository stockLocationRepository;

    private static StockLocationJpa buildLocation(String id, String code, LocationKind kind) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(id);
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(LocationType.STORE);
        loc.setKind(kind);
        loc.setActive(true);
        return loc;
    }

    @Test
    void processShouldAggregateLinesAndMarkFactureValidee() {
        when(salesStockLocationResolver.resolveToStorageArea("RAYON-A")).thenReturn("RAYON-A");
        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(
                Optional.of(buildLocation("loc-1", "RAYON-A", LocationKind.STORAGE_AREA)));
        VenteProcessor processor = new VenteProcessor(invoiceStockPort, invoiceTraceabilityService, salesStockLocationResolver, stockLocationRepository);

        Facture facture = new Facture();
        facture.setStatut(FactureStatus.EN_ATTENTE);
        facture.setLignes(List.of(
                LigneFacture.builder().produitId("p-1").unite("l").quantite(2.0).localisation("RAYON-A").build(),
                LigneFacture.builder().produitId("p-1").unite("l").quantite(3.0).localisation("RAYON-A").build(),
                LigneFacture.builder().produitId("p-2").unite("kg").quantite(1.5).localisation("RAYON-A").build()
        ));

        processor.process(facture, "user-1");

        verify(invoiceStockPort).applyInvoiceStockSync(eq(null), any(), eq("user-1"));
        assertEquals(FactureStatus.VALIDEE, facture.getStatut());
    }

    @Test
    void validationDoesNotExitStockButFirstPaymentDoes() {
        when(salesStockLocationResolver.resolveToStorageArea("RAYON-A")).thenReturn("RAYON-A");
        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(
                Optional.of(buildLocation("loc-1", "RAYON-A", LocationKind.STORAGE_AREA)));
        VenteProcessor processor = new VenteProcessor(invoiceStockPort, invoiceTraceabilityService, salesStockLocationResolver, stockLocationRepository);
        Facture facture = new Facture();
        facture.setStatut(FactureStatus.EN_ATTENTE);
        facture.setLignes(List.of(
                LigneFacture.builder().produitId("p-1").unite("piece").quantite(1d).localisation("RAYON-A").build()));

        processor.validateBeforePayment(facture, "user-1");

        assertEquals(FactureStatus.VALIDEE, facture.getStatut());
        verify(invoiceStockPort, org.mockito.Mockito.never()).applyInvoiceStockSync(any(), any(), any());

        processor.applyStockAfterFirstPayment(facture, "user-1");
        processor.applyStockAfterFirstPayment(facture, "user-1");

        verify(invoiceStockPort).applyInvoiceStockSync(eq(null), any(), eq("user-1"));
        assertEquals(true, facture.isStockExitProcessed());
    }

    @Test
    void processShouldUseExplicitLocationWhenProvided() {
        when(salesStockLocationResolver.resolveToStorageArea("RESERVE")).thenReturn("RESERVE");
        when(stockLocationRepository.findByCode("RESERVE")).thenReturn(
                Optional.of(buildLocation("loc-2", "RESERVE", LocationKind.STORAGE_AREA)));
        VenteProcessor processor = new VenteProcessor(invoiceStockPort, invoiceTraceabilityService, salesStockLocationResolver, stockLocationRepository);

        Facture facture = new Facture();
        facture.setStatut(FactureStatus.EN_ATTENTE);
        facture.setLignes(List.of(
                LigneFacture.builder().produitId("p-1").unite("l").quantite(2.0)
                        .localisation("RESERVE").build()
        ));

        processor.process(facture, "user-1");

        verify(invoiceStockPort).applyInvoiceStockSync(eq(null), any(), eq("user-1"));
        assertEquals("RESERVE", facture.getLignes().get(0).getLocalisation());
    }

    @Test
    void processShouldRejectInvalidSaleLineBeforeStockCall() {
        VenteProcessor processor = new VenteProcessor(invoiceStockPort, invoiceTraceabilityService, salesStockLocationResolver, stockLocationRepository);
        Facture facture = new Facture();
        facture.setLignes(List.of(
                LigneFacture.builder().produitId(" ").unite("l").quantite(2.0).build()
        ));

        assertThrows(IllegalArgumentException.class, () -> processor.process(facture, "user-1"));
    }

    @Test
    void shouldKeepStoreRootAsSaleLocationWithoutRedistributingStock() {
        when(salesStockLocationResolver.resolveToStorageArea("MAGASIN")).thenReturn("MAGASIN");
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(
                Optional.of(buildLocation("loc-1", "MAGASIN", LocationKind.ROOT)));
        VenteProcessor processor = new VenteProcessor(invoiceStockPort, invoiceTraceabilityService, salesStockLocationResolver, stockLocationRepository);

        Facture facture = new Facture();
        facture.setStatut(FactureStatus.EN_ATTENTE);
        facture.setLignes(List.of(
                LigneFacture.builder().produitId("p-1").unite("l").quantite(2.0).localisation("MAGASIN").build()
        ));

        processor.process(facture, "user-1");

        verify(invoiceStockPort).applyInvoiceStockSync(eq(null), any(), eq("user-1"));
        assertEquals("MAGASIN", facture.getLignes().get(0).getLocalisation());
        assertEquals(FactureStatus.VALIDEE, facture.getStatut());
    }

    @Test
    void shouldAcceptStorageAreaForSale() {
        when(salesStockLocationResolver.resolveToStorageArea("RAYON-A")).thenReturn("RAYON-A");
        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(
                Optional.of(buildLocation("loc-1", "RAYON-A", LocationKind.STORAGE_AREA)));
        VenteProcessor processor = new VenteProcessor(invoiceStockPort, invoiceTraceabilityService, salesStockLocationResolver, stockLocationRepository);

        Facture facture = new Facture();
        facture.setStatut(FactureStatus.EN_ATTENTE);
        facture.setLignes(List.of(
                LigneFacture.builder().produitId("p-1").unite("l").quantite(2.0).localisation("RAYON-A").build()
        ));

        processor.process(facture, "user-1");

        assertEquals(FactureStatus.VALIDEE, facture.getStatut());
    }

    @Test
    void shouldRejectUnknownLocationForSale() {
        when(salesStockLocationResolver.resolveToStorageArea("UNKNOWN")).thenReturn("UNKNOWN");
        when(stockLocationRepository.findByCode("UNKNOWN")).thenReturn(Optional.empty());
        VenteProcessor processor = new VenteProcessor(invoiceStockPort, invoiceTraceabilityService, salesStockLocationResolver, stockLocationRepository);

        Facture facture = new Facture();
        facture.setLignes(List.of(
                LigneFacture.builder().produitId("p-1").unite("l").quantite(2.0).localisation("UNKNOWN").build()
        ));

        assertThrows(IllegalStateException.class,
                () -> processor.process(facture, "user-1"));
    }
}

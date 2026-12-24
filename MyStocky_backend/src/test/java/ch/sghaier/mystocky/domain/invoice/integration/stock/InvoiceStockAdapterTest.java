package ch.sghaier.mystocky.domain.invoice.integration.stock;

import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.services.facture.FactureStockState;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockExitRequest;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InvoiceStockAdapterTest {

    @Mock
    private StockWorkflowFacade stockWorkflowFacade;
    @Mock
    private DefaultLocationResolver defaultLocationResolver;
    @Mock
    private SalesStockLocationResolver salesStockLocationResolver;
    @Mock
    private JpaStockLocationRepository stockLocationRepository;

    private InvoiceStockAdapter adapter;

    @BeforeEach
    void setUp() {
        StockLocationJpa storageArea = mock(StockLocationJpa.class);
        lenient().when(storageArea.getKind()).thenReturn(LocationKind.STORAGE_AREA);
        lenient().when(storageArea.getActive()).thenReturn(true);
        lenient().when(stockLocationRepository.findByCode(anyString())).thenReturn(Optional.of(storageArea));
        adapter = new InvoiceStockAdapter(stockWorkflowFacade, defaultLocationResolver, salesStockLocationResolver, stockLocationRepository);
    }

    @Test
    void creation_of_sale_invoice_calls_exit() {
        LigneFacture l = LigneFacture.builder()
                .produitId("prod-1")
                .quantite(2d)
                .unite("pcs")
                .localisation("LOC1")
                .build();

        FactureStockState after = new FactureStockState("inv-1", "FAC-1", TypeFacture.VENTE, null, null, List.of(l));

        adapter.applyInvoiceStockSync(null, after, "user-1");

        ArgumentCaptor<StockExitRequest> cap = ArgumentCaptor.forClass(StockExitRequest.class);
        verify(stockWorkflowFacade, times(1)).exit(cap.capture());
        StockExitRequest req = cap.getValue();
        assertEquals("prod-1", req.productId());
        assertEquals("LOC1", req.locationCode());
        assertEquals(2d, req.quantity());
        assertEquals("piece", req.unit());
        assertEquals("inv-1", req.destinationReference());
    }

    @Test
    void sale_at_store_root_keeps_the_selected_location_code() {
        StockLocationJpa store = mock(StockLocationJpa.class);
        when(store.getKind()).thenReturn(LocationKind.ROOT);
        when(store.getType()).thenReturn(LocationType.STORE);
        when(store.getActive()).thenReturn(true);
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(Optional.of(store));

        LigneFacture line = LigneFacture.builder()
                .produitId("prod-site")
                .quantite(1d)
                .unite("piece")
                .localisation("MAGASIN")
                .build();
        FactureStockState after = new FactureStockState(
                "inv-site", "FAC-SITE", TypeFacture.VENTE, null, null, List.of(line));

        adapter.applyInvoiceStockSync(null, after, "user-site");

        ArgumentCaptor<StockExitRequest> captor = ArgumentCaptor.forClass(StockExitRequest.class);
        verify(stockWorkflowFacade).exit(captor.capture());
        assertEquals("MAGASIN", captor.getValue().locationCode());
        verify(salesStockLocationResolver, never()).resolveToStorageArea(anyString());
    }

    @Test
    void creation_of_purchase_invoice_calls_entry() {
        LigneFacture l = LigneFacture.builder()
                .produitId("prod-2")
                .quantite(5d)
                .unite("box")
                .localisation("LOC2")
                .build();

        FactureStockState after = new FactureStockState("inv-2", "FAC-2", TypeFacture.ACHAT, null, null, List.of(l));

        adapter.applyInvoiceStockSync(null, after, "user-2");

        ArgumentCaptor<StockEntryRequest> cap = ArgumentCaptor.forClass(StockEntryRequest.class);
        verify(stockWorkflowFacade, times(1)).entry(cap.capture());
        StockEntryRequest req = cap.getValue();
        assertEquals("prod-2", req.productId());
        assertEquals("LOC2", req.locationCode());
        assertEquals(5d, req.quantity());
        assertEquals("box", req.unit());
        assertEquals("inv-2", req.sourceReference());
    }

    @Test
    void cancellation_of_sale_performs_entry() {
        LigneFacture l = LigneFacture.builder()
                .produitId("prod-3")
                .quantite(3d)
                .unite("pcs")
                .localisation("LOC3")
                .build();
        Facture f = Facture.builder().id("inv-3").numeroFacture("FAC-3").type(TypeFacture.VENTE).statut(FactureStatus.VALIDEE).lignes(List.of(l)).build();
        f.setStockExitProcessed(true);

        adapter.applyCancellationStockSync(f, "user-3");

        ArgumentCaptor<StockEntryRequest> cap = ArgumentCaptor.forClass(StockEntryRequest.class);
        verify(stockWorkflowFacade, times(1)).entry(cap.capture());
        StockEntryRequest req = cap.getValue();
        assertEquals("prod-3", req.productId());
        assertEquals("LOC3", req.locationCode());
        assertEquals(3d, req.quantity());
        assertEquals("piece", req.unit());
    }

    @Test
    void cancellingValidatedUnpaidSaleDoesNotRestoreStock() {
        Facture f = Facture.builder().id("inv-3-open").numeroFacture("FAC-3-OPEN")
                .type(TypeFacture.VENTE).statut(FactureStatus.VALIDEE)
                .lignes(List.of(LigneFacture.builder().produitId("prod-3").quantite(3d)
                        .unite("pcs").localisation("LOC3").build())).build();

        adapter.applyCancellationStockSync(f, "user-3");

        verifyNoInteractions(stockWorkflowFacade);
    }

    @Test
    void aggregation_combines_lines_before_calling_facade() {
        LigneFacture l1 = LigneFacture.builder()
                .produitId("prod-4")
                .quantite(2d)
                .unite("pcs")
                .localisation("LOC1")
                .build();
        LigneFacture l2 = LigneFacture.builder()
                .produitId("prod-4")
                .quantite(3d)
                .unite("piece")
                .localisation("LOC1")
                .build();

        FactureStockState after = new FactureStockState("inv-4", "FAC-4", TypeFacture.VENTE, null, null, List.of(l1, l2));

        adapter.applyInvoiceStockSync(null, after, "user-4");

        ArgumentCaptor<StockExitRequest> cap = ArgumentCaptor.forClass(StockExitRequest.class);
        verify(stockWorkflowFacade, times(1)).exit(cap.capture());
        StockExitRequest req = cap.getValue();
        assertEquals(5d, req.quantity());
        assertEquals("piece", req.unit());
    }

    @Test
    void empty_invoice_does_nothing() {
        FactureStockState after = new FactureStockState("inv-5", "FAC-5", TypeFacture.VENTE, null, null, List.of());
        adapter.applyInvoiceStockSync(null, after, "user-5");
        verifyNoInteractions(stockWorkflowFacade);
    }
}

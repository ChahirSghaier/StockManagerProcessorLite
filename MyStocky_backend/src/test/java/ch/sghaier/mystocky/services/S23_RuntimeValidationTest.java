package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockAdapter;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockExitRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.services.facture.FactureStockState;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.services.produit.ProductStockView;
import ch.sghaier.mystocky.services.produit.StockUnitConverter;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * S23-E: Runtime Validation — Packaging, Stock, Location, Invoice integration tests.
 *
 * Validates all S23 invariants:
 * - S23-B: Packaging convention (fromUnit=grand, toUnit=petit, factor>0)
 * - S23-C: StockUnitConverter = single canonical engine, contradiction detection, strict resolution
 * - S23-D: DefaultLocationResolver = STORAGE_AREA only
 * - InvoiceStockAdapter: uses correct location for ACHAT fallback
 */
@ExtendWith(MockitoExtension.class)
class S23_RuntimeValidationTest {

    private final StockUnitConverter converter = new StockUnitConverter();

    // === S23-B: Packaging Convention ===

    @Nested
    class PackagingConvention {

        @Test
        void cartonToPieceFollowsConventionFromGrandToPetit() {
            ProductJpa jpa = jpaWithRules("piece", List.of(
                    Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24)
            ));

            StockUnitConverter.ResolvedStockUnit resolved = converter
                    .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "carton");

            assertEquals("piece", resolved.resolvedUnit());
            assertEquals(0, resolved.convert(new BigDecimal("2")).compareTo(new BigDecimal("48")));
        }

        @Test
        void multiHopConversionResolvesCorrectly() {
            ProductJpa jpa = jpaWithRules("piece", List.of(
                    Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                    Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
            ));

            StockUnitConverter.ResolvedStockUnit resolved = converter
                    .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "palette");

            assertEquals("piece", resolved.resolvedUnit());
            // 2 palettes × 50 cartons/palette × 24 pièces/carton = 2400 pièces
            assertEquals(0, resolved.convert(new BigDecimal("2")).compareTo(new BigDecimal("2400")));
        }

        @Test
        void baseUnitResolvesDirectlyWithoutRules() {
            ProductJpa jpa = jpaWithRules("piece", List.of());

            StockUnitConverter.ResolvedStockUnit resolved = converter
                    .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "piece");

            assertEquals("piece", resolved.resolvedUnit());
            assertEquals(0, resolved.convert(new BigDecimal("10")).compareTo(new BigDecimal("10")));
        }

        @Test
        void metricConversionPreservesPrecision() {
            ProductJpa jpa = jpaWithRules("kg", List.of(
                    Map.of("fromUnit", "g", "toUnit", "kg", "factor", 0.001)
            ));

            StockUnitConverter.ResolvedStockUnit resolved = converter
                    .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "g");

            BigDecimal result = resolved.convert(new BigDecimal("500"));
            assertEquals("kg", resolved.resolvedUnit());
            assertEquals(0, result.compareTo(new BigDecimal("0.500000")));
        }
    }

    // === S23-C: StockUnitConverter Strict Resolution ===

    @Nested
    class StrictResolution {

        @Test
        void unresolvedUnitThrowsIllegalState() {
            ProductJpa jpa = jpaWithRules("piece", List.of(
                    Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 20)
            ));

            assertThrows(IllegalStateException.class,
                    () -> converter.resolveToExistingStockUnitOrThrow(
                            ProductStockView.fromProductJpa(jpa), "carton"));
        }

        @Test
        void unitNotInRulesThrowsNotFoundException() {
            ProductJpa jpa = jpaWithRules("piece", List.of(
                    Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24)
            ));

            assertThrows(ch.sghaier.mystocky.exception.NotFoundException.class,
                    () -> converter.resolveToExistingStockUnitOrThrow(
                            ProductStockView.fromProductJpa(jpa), "litre"));
        }
    }

    // === S23-D: DefaultLocationResolver ===

    @Nested
    class DefaultLocationResolverBehavior {

        @Mock
        JpaStockLocationRepository stockLocationRepository;
        @Mock
        LocationFactory locationFactory;

        DefaultLocationResolver resolver;

        @BeforeEach
        void setUp() {
            resolver = new DefaultLocationResolver(stockLocationRepository, locationFactory);
        }

        @Test
        void alwaysResolvesToStorageArea() {
            StockLocationJpa store = newLocation("s-1", "MAGASIN", LocationType.STORE, LocationKind.ROOT);
            StockLocationJpa sa = newLocation("sa-1", "RAYON_A", LocationType.STORE, LocationKind.STORAGE_AREA);
            when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(store));
            when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(sa));

            String code = resolver.getDefaultLocationCode();
            assertEquals("RAYON_A", code);
        }

        @Test
        void throwsWhenNoStorageAreaExists() {
            StockLocationJpa store = newLocation("s-1", "MAGASIN", LocationType.STORE, LocationKind.ROOT);
            StockLocationJpa dept = newLocation("d-1", "RAYONS", LocationType.STORE, LocationKind.DEPARTMENT);
            when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(store));
            when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(dept));
            when(stockLocationRepository.findByParent_Code("RAYONS")).thenReturn(List.of());

            assertThrows(DomainException.class, () -> resolver.getDefaultLocationCode());
        }

        @Test
        void throwsWhenNoLocationsExist() {
            when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of());

            assertThrows(DomainException.class, () -> resolver.getDefaultLocationCode());
        }

        @Test
        void traversesDeepHierarchyToFindStorageArea() {
            StockLocationJpa store = newLocation("s-1", "MAGASIN", LocationType.STORE, LocationKind.ROOT);
            StockLocationJpa dept = newLocation("d-1", "RAYONS", LocationType.STORE, LocationKind.DEPARTMENT);
            StockLocationJpa sa = newLocation("sa-1", "RAYON_A", LocationType.STORE, LocationKind.STORAGE_AREA);
            when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(store));
            when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(dept));
            when(stockLocationRepository.findByParent_Code("RAYONS")).thenReturn(List.of(sa));

            String code = resolver.getDefaultLocationCode();
            assertEquals("RAYON_A", code);
        }
    }

    // === InvoiceStockAdapter: ACHAT Fallback with STORAGE_AREA ===

    @Nested
    class InvoiceStockAdapterLocation {

        @Mock
        StockWorkflowFacade stockWorkflowFacade;
        @Mock
        DefaultLocationResolver defaultLocationResolver;
        @Mock
        SalesStockLocationResolver salesStockLocationResolver;
        @Mock
        JpaStockLocationRepository stockLocationRepository;

        InvoiceStockAdapter adapter;

        @BeforeEach
        void setUp() {
            StockLocationJpa storageArea = mock(StockLocationJpa.class);
            lenient().when(storageArea.getKind()).thenReturn(LocationKind.STORAGE_AREA);
            lenient().when(storageArea.getActive()).thenReturn(true);
            lenient().when(stockLocationRepository.findByCode(anyString())).thenReturn(Optional.of(storageArea));
            adapter = new InvoiceStockAdapter(stockWorkflowFacade, defaultLocationResolver, salesStockLocationResolver, stockLocationRepository);
        }

        @Test
        void achatWithEmptyLocationUsesResolver() {
            when(defaultLocationResolver.getDefaultLocationCode()).thenReturn("RAYON_A");

            LigneFacture l = LigneFacture.builder()
                    .produitId("prod-1")
                    .quantite(5d)
                    .unite("carton")
                    .localisation("")
                    .build();

            FactureStockState after = new FactureStockState("inv-1", "FAC-1", TypeFacture.ACHAT, null, null, List.of(l));

            adapter.applyInvoiceStockSync(null, after, "user-1");

            ArgumentCaptor<StockEntryRequest> cap = ArgumentCaptor.forClass(StockEntryRequest.class);
            verify(stockWorkflowFacade, times(1)).entry(cap.capture());
            assertEquals("RAYON_A", cap.getValue().locationCode());
        }

        @Test
        void venteWithEmptyLocationThrows() {
            LigneFacture l = LigneFacture.builder()
                    .produitId("prod-2")
                    .quantite(2d)
                    .unite("piece")
                    .localisation("")
                    .build();

            FactureStockState after = new FactureStockState("inv-2", "FAC-2", TypeFacture.VENTE, null, null, List.of(l));

            assertThrows(IllegalStateException.class,
                    () -> adapter.applyInvoiceStockSync(null, after, "user-2"));
        }

        @Test
        void nonStockLocationIsResolvedForSale() {
            StockLocationJpa rootLoc = mock(StockLocationJpa.class);
            lenient().when(rootLoc.getKind()).thenReturn(LocationKind.ROOT);
            lenient().when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(Optional.of(rootLoc));
            when(salesStockLocationResolver.resolveToStorageArea("MAGASIN")).thenReturn("RAYON_A");

            LigneFacture l = LigneFacture.builder()
                    .produitId("prod-3")
                    .quantite(1d)
                    .unite("piece")
                    .localisation("MAGASIN")
                    .build();

            FactureStockState after = new FactureStockState("inv-3", "FAC-3", TypeFacture.VENTE, null, null, List.of(l));

            adapter.applyInvoiceStockSync(null, after, "user-3");

            ArgumentCaptor<StockExitRequest> cap = ArgumentCaptor.forClass(StockExitRequest.class);
            verify(stockWorkflowFacade, times(1)).exit(cap.capture());
            assertEquals("RAYON_A", cap.getValue().locationCode());
        }

        @Test
        void cancellationReturnsStockToOriginalLocation() {
            LigneFacture l = LigneFacture.builder()
                    .produitId("prod-4")
                    .quantite(3d)
                    .unite("piece")
                    .localisation("RAYON_A")
                    .build();
            Facture f = Facture.builder()
                    .id("inv-4")
                    .numeroFacture("FAC-4")
                    .type(TypeFacture.VENTE)
                    .statut(FactureStatus.VALIDEE)
                    .lignes(List.of(l))
                    .build();
            f.setStockExitProcessed(true);

            adapter.applyCancellationStockSync(f, "user-4");

            ArgumentCaptor<StockEntryRequest> cap = ArgumentCaptor.forClass(StockEntryRequest.class);
            verify(stockWorkflowFacade, times(1)).entry(cap.capture());
            assertEquals("RAYON_A", cap.getValue().locationCode());
            assertEquals(3d, cap.getValue().quantity());
        }

        @Test
        void draftInvoiceCancellationDoesNothing() {
            LigneFacture l = LigneFacture.builder()
                    .produitId("prod-5")
                    .quantite(1d)
                    .unite("piece")
                    .localisation("RAYON_A")
                    .build();
            Facture f = Facture.builder()
                    .id("inv-5")
                    .numeroFacture("FAC-5")
                    .type(TypeFacture.VENTE)
                    .statut(FactureStatus.EN_ATTENTE)
                    .lignes(List.of(l))
                    .build();

            adapter.applyCancellationStockSync(f, "user-5");

            verifyNoInteractions(stockWorkflowFacade);
        }
    }

    // === Helpers ===

    private ProductJpa jpaWithRules(String baseUnit, List<Map<String, Object>> rules) {
        ProductJpa jpa = new ProductJpa();
        jpa.setId("test-product");
        jpa.setSku("SKU-TEST");
        jpa.setActif(true);
        jpa.setBaseUnit(baseUnit);
        jpa.setAttributs(toJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", baseUnit,
                        "rules", rules
                )
        )));
        return jpa;
    }

    private StockLocationJpa newLocation(String id, String code, LocationType type, LocationKind kind) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(id);
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(type);
        loc.setKind(kind);
        loc.setActive(true);
        loc.setDisplayOrder(0);
        loc.setCreatedAt(java.time.LocalDateTime.now());
        loc.setUpdatedAt(java.time.LocalDateTime.now());
        return loc;
    }

    private String toJson(Object value) {
        try { return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(value); }
        catch (Exception e) { return "{}"; }
    }
}

package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.dto.produit.StockLocationActiveResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationCreateRequest;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.services.UiConfigService;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StockLocationAdminServiceTest {

    @Mock
    private JpaProductRepository jpaProductRepository;

    @Mock
    private JpaStockMovementRepository stockMovementRepository;

    @Mock
    private JpaStockLocationRepository stockLocationRepository;

    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository stockBalanceRepository;

    @Mock
    private StockUnitConverter stockUnitConverter;

    @Mock
    private CommercialUnitSemanticsService commercialUnitSemanticsService;

    @Mock
    private UiConfigService uiConfigService;

    @Mock
    private ProductJsonParser productJsonParser;

    @Mock
    private LocationFactory locationFactory;

    @Mock
    private ch.sghaier.mystocky.services.stock.LocationHierarchyPolicy locationHierarchyPolicy;

    @Mock
    private org.springframework.context.ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private StockLocationAdminService stockLocationAdminService;

    @Test
    void createLocationFromCommandShouldCreateLocationUnderParent() {
        StockLocationJpa parent = new StockLocationJpa();
        parent.setId("parent-1");
        parent.setCode("MAGASIN");

        StockLocationJpa created = new StockLocationJpa();
        created.setId("loc-1");
        created.setCode("MAGASIN_RAYON_BOISSONS");
        created.setLabel("Rayon boissons");
        created.setActive(true);

        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(java.util.Optional.of(parent));
        when(locationFactory.createChild(parent, "Rayon boissons", LocationKind.DEPARTMENT))
                .thenReturn(created);
        when(stockLocationRepository.save(created)).thenReturn(created);
        when(stockBalanceRepository.aggregateStockByLocationAndProduct()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByFromLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByToLocationCode()).thenReturn(List.of());

        StockLocationActiveResponse response = stockLocationAdminService.createLocationFromCommand(
                "Rayon boissons", "DEPARTMENT", "MAGASIN", "user-1");

        assertEquals("MAGASIN_RAYON_BOISSONS", response.getCode());
        verify(stockLocationRepository).save(created);
    }

    @Test
    void createLocationShouldRejectDuplicateCode() {
        StockLocationCreateRequest request = new StockLocationCreateRequest();
        request.setCode("MAG-RAYON-A");

        when(stockLocationRepository.existsByCode("MAG-RAYON-A")).thenReturn(true);

        assertThrows(IllegalArgumentException.class,
                () -> stockLocationAdminService.createLocation(request, "user-1"));
    }

    @Test
    void createLocationFromCommandShouldRejectDuplicateGeneratedCode() {
        StockLocationJpa parent = new StockLocationJpa();
        parent.setId("parent-1");
        parent.setCode("MAGASIN");

        StockLocationJpa created = new StockLocationJpa();
        created.setId("loc-dup");
        created.setCode("MAGASIN_RAYON_BOISSONS");

        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(java.util.Optional.of(parent));
        when(locationFactory.createChild(parent, "Rayon boissons", LocationKind.DEPARTMENT))
                .thenReturn(created);
        when(stockLocationRepository.existsByCode("MAGASIN_RAYON_BOISSONS")).thenReturn(true);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> stockLocationAdminService.createLocationFromCommand(
                        "Rayon boissons", "DEPARTMENT", "MAGASIN", "user-1"));

        assertTrue(ex.getMessage().contains("already exists"));
        verify(stockLocationRepository, never()).save(created);
    }

    @Test
    void archiveConfiguredLocationShouldSetInactiveWhenLocationHasNoStockAndNoMovement() {
        StockLocationJpa depotA = new StockLocationJpa();
        depotA.setId("loc-depot-id");
        depotA.setCode("DEPOT_A");
        depotA.setActive(true);

        when(stockLocationRepository.findByCode("DEPOT_A")).thenReturn(java.util.Optional.of(depotA));
        when(stockBalanceRepository.aggregateStockByLocationAndProduct()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByFromLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByToLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countByFromLocationCodeOrToLocationCode("DEPOT_A")).thenReturn(0L);

        stockLocationAdminService.archiveConfiguredLocation("DEPOT_A", "admin-1");

        assertFalse(depotA.getActive());
        verify(stockLocationRepository).save(depotA);
        verify(eventPublisher).publishEvent(any(ch.sghaier.mystocky.events.LocationArchivedEvent.class));
    }

    @Test
    void archiveConfiguredLocationShouldRejectLocationWithMovementHistory() {
        StockLocationJpa depotA = new StockLocationJpa();
        depotA.setId("loc-depot-id");
        depotA.setCode("DEPOT_A");
        depotA.setActive(true);

        when(stockLocationRepository.findByCode("DEPOT_A")).thenReturn(java.util.Optional.of(depotA));
        when(stockBalanceRepository.aggregateStockByLocationAndProduct()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByFromLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByToLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countByFromLocationCodeOrToLocationCode("DEPOT_A")).thenReturn(1L);

        assertThrows(
                IllegalStateException.class,
                () -> stockLocationAdminService.archiveConfiguredLocation("DEPOT_A", "admin-1")
        );

        assertTrue(depotA.getActive());
        verify(stockLocationRepository, never()).save(depotA);
    }

    @Test
    void updateLocationCannotDeactivateLocationWithActiveChildren() {
        StockLocationJpa parent = new StockLocationJpa();
        parent.setId("parent-id");
        parent.setCode("RAYON-A");
        parent.setActive(true);

        StockLocationJpa child = new StockLocationJpa();
        child.setId("child-id");
        child.setCode("RAYON-A-STORAGE");
        child.setActive(true);
        child.setParent(parent);

        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(java.util.Optional.of(parent));
        when(stockLocationRepository.findByParent_Code("RAYON-A")).thenReturn(List.of(child));

        assertThrows(IllegalStateException.class,
                () -> stockLocationAdminService.updateLocation("RAYON-A", null, false, null));

        assertTrue(parent.getActive());
        verify(stockLocationRepository, never()).save(parent);
    }

    @Test
    void listActiveLocationsShouldSkipCorruptProductInsteadOfFailingWholeEndpoint() throws Exception {
        ProductJpa validProduct = jpaWithStock("product-ok", "SKU-OK", LocationDisplayHelper.MAGASIN, BigDecimal.TEN);
        ProductJpa corruptProduct = jpaWithStock("product-bad", "SKU-BAD", LocationDisplayHelper.MAGASIN, BigDecimal.ONE);

        ch.sghaier.mystocky.domain.entity.StockBalanceJpa validBalance = new ch.sghaier.mystocky.domain.entity.StockBalanceJpa();
        validBalance.setProduct(validProduct);
        StockLocationJpa locMagasin = new StockLocationJpa();
        locMagasin.setId("loc-magasin-id");
        locMagasin.setCode(LocationDisplayHelper.MAGASIN);
        locMagasin.setActive(true);
        locMagasin.setDisplayOrder(0);
        validBalance.setLocation(locMagasin);
        validBalance.setCurrentQuantity(10.0);
        
        ch.sghaier.mystocky.domain.entity.StockBalanceJpa corruptBalance = new ch.sghaier.mystocky.domain.entity.StockBalanceJpa();
        corruptBalance.setProduct(corruptProduct);
        corruptBalance.setLocation(locMagasin);
        corruptBalance.setCurrentQuantity(1.0);

        when(stockBalanceRepository.aggregateStockByLocationAndProduct()).thenReturn(List.of(
                new Object[]{LocationDisplayHelper.MAGASIN, "product-ok", 10.0},
                new Object[]{LocationDisplayHelper.MAGASIN, "product-bad", 1.0}
        ));
        when(jpaProductRepository.findAllById(any())).thenReturn(List.of(validProduct, corruptProduct));
        when(stockLocationRepository.findAllActiveOrdered()).thenReturn(List.of(locMagasin));
        when(stockMovementRepository.countGroupedByFromLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByToLocationCode()).thenReturn(List.of());
        when(stockUnitConverter.snapshotForProduct(any(ProductStockView.class)))
                .thenAnswer(invocation -> {
                    ProductStockView view = invocation.getArgument(0);
                    if ("product-bad".equals(view.productId())) {
                        throw new IllegalArgumentException("unit system legacy invalide");
                    }
                    return new StockUnitConverter.UnitViewSnapshot("piece", Map.of("piece", BigDecimal.ONE));
                });

        List<StockLocationActiveResponse> locations = Assertions.assertDoesNotThrow(
                () -> stockLocationAdminService.listActiveLocations()
        );

        assertFalse(locations.isEmpty());
        var magasin = locations.stream()
                .filter(location -> LocationDisplayHelper.MAGASIN.equals(location.getCode()))
                .findFirst()
                .orElseThrow();

        assertTrue(magasin.isActive());
        assertEquals(2, magasin.getProductCount());
        assertEquals(new BigDecimal("10.000"), magasin.getQuantityByBaseUnit().get("piece"));
    }

    @Test
    void listLocationProductQuantitiesShouldSkipCorruptProductAndReturnValidRows() throws Exception {
        ProductJpa validProduct = jpaWithStock("product-ok", "SKU-OK", LocationDisplayHelper.ENTREPOT_A, BigDecimal.valueOf(6));

        ch.sghaier.mystocky.domain.entity.StockBalanceJpa validBalance = new ch.sghaier.mystocky.domain.entity.StockBalanceJpa();
        validBalance.setProduct(validProduct);
        StockLocationJpa locEntrepotA = new StockLocationJpa();
        locEntrepotA.setCode(LocationDisplayHelper.ENTREPOT_A);
        validBalance.setLocation(locEntrepotA);
        validBalance.setCurrentQuantity(6.0);
        validBalance.setLastMovementTimestamp(java.time.LocalDateTime.of(2026, 8, 1, 10, 0));

        when(stockBalanceRepository.findAll(any(org.springframework.data.jpa.domain.Specification.class), any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(validBalance)));
        when(stockUnitConverter.snapshotForProduct(any(ProductStockView.class)))
                .thenReturn(new StockUnitConverter.UnitViewSnapshot("piece", Map.of("piece", BigDecimal.ONE)));
        when(commercialUnitSemanticsService.buildQuantityDisplay(any(ProductJpa.class), any(BigDecimal.class), any(String.class)))
                .thenReturn("6 piece(s)");
        when(commercialUnitSemanticsService.buildConditioningSummary(any(ProductJpa.class)))
                .thenReturn(List.of("Carton x 12"));
        when(commercialUnitSemanticsService.buildReferencePrices(any(ProductJpa.class), any()))
                .thenReturn(List.of());

        var page = Assertions.assertDoesNotThrow(() -> stockLocationAdminService.listLocationProductQuantities(
                LocationDisplayHelper.ENTREPOT_A,
                0,
                20,
                null,
                null,
                null,
                "sku",
                "asc"
        ));

        assertEquals(1, page.getTotalElements());
        assertEquals("product-ok", page.getContent().get(0).getProductId());
        assertEquals(new BigDecimal("6.000"), page.getContent().get(0).getQuantity());
        assertEquals(List.of("Carton x 12"), page.getContent().get(0).getConditioningSummary());
        assertEquals(java.time.LocalDateTime.of(2026, 8, 1, 10, 0), page.getContent().get(0).getLastUpdate());
    }

    @Test
    void listLocationProductQuantitiesRejectsMissingBaseConversionInsteadOfAssumingIdentity() {
        ProductJpa product = jpaWithStock("product-unit-mismatch", "SKU-MISMATCH", "STORAGE-A", BigDecimal.valueOf(2));
        product.setBaseUnit("carton");
        product.setUnitSystem("carton");

        ch.sghaier.mystocky.domain.entity.StockBalanceJpa balance = new ch.sghaier.mystocky.domain.entity.StockBalanceJpa();
        balance.setProduct(product);
        StockLocationJpa location = new StockLocationJpa();
        location.setCode("STORAGE-A");
        balance.setLocation(location);
        balance.setCurrentQuantity(2.0);
        when(stockBalanceRepository.findAll(any(org.springframework.data.jpa.domain.Specification.class), any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(balance)));
        when(stockUnitConverter.snapshotForProduct(any(ProductStockView.class)))
                .thenReturn(new StockUnitConverter.UnitViewSnapshot("piece", Map.of("piece", BigDecimal.ONE)));

        assertThrows(DomainException.class, () -> stockLocationAdminService.listLocationProductQuantities(
                "STORAGE-A", 0, 20, null, null, null, null, null));
        verify(commercialUnitSemanticsService, never())
                .buildQuantityDisplay(any(ProductJpa.class), any(BigDecimal.class), any(String.class));
    }

    @Test
    void createConfiguredLocationShouldMaterializeMissingRow() {
        when(uiConfigService.createStockLocation("STORE", "user-1")).thenReturn("MAGASIN");
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(java.util.Optional.empty());

        StockLocationJpa created = new StockLocationJpa();
        created.setId("loc-magasin");
        created.setCode("MAGASIN");
        created.setLabel("Magasin");
        created.setType(ch.sghaier.mystocky.domain.location.LocationType.STORE);
        created.setKind(LocationKind.ROOT);
        created.setActive(true);

        when(locationFactory.createSystemRoot(ch.sghaier.mystocky.domain.location.LocationType.STORE, "MAGASIN"))
                .thenReturn(created);
        when(stockLocationRepository.save(created)).thenReturn(created);
        when(stockBalanceRepository.aggregateStockByLocationAndProduct()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByFromLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByToLocationCode()).thenReturn(List.of());

        StockLocationActiveResponse response = stockLocationAdminService.createConfiguredLocation("STORE", "user-1");

        assertEquals("MAGASIN", response.getCode());
        assertEquals("STORE", response.getType());
        assertTrue(response.isActive());
        verify(stockLocationRepository).save(created);
    }

    @Test
    void createConfiguredLocationShouldReuseExistingRow() {
        when(uiConfigService.createStockLocation("STORE", "user-1")).thenReturn("MAGASIN");
        StockLocationJpa existing = new StockLocationJpa();
        existing.setId("loc-magasin");
        existing.setCode("MAGASIN");
        existing.setLabel("Magasin");
        existing.setType(ch.sghaier.mystocky.domain.location.LocationType.STORE);
        existing.setKind(LocationKind.ROOT);
        existing.setActive(true);
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(java.util.Optional.of(existing));
        when(stockBalanceRepository.aggregateStockByLocationAndProduct()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByFromLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByToLocationCode()).thenReturn(List.of());

        StockLocationActiveResponse response = stockLocationAdminService.createConfiguredLocation("STORE", "user-1");

        assertEquals("MAGASIN", response.getCode());
        verify(stockLocationRepository, never()).save(any());
    }

    @Test
    void updateLocationWithBlankParentCodeShouldRejectDetachingNonRoot() {
        StockLocationJpa parent = new StockLocationJpa();
        parent.setId("parent-1");
        parent.setCode("MAGASIN");

        StockLocationJpa entity = new StockLocationJpa();
        entity.setId("loc-1");
        entity.setCode("RAYON-A");
        entity.setLabel("Rayon A");
        entity.setKind(LocationKind.DEPARTMENT);
        entity.setParent(parent);

        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(java.util.Optional.of(entity));
        doThrow(new DomainException("parent obligatoire"))
                .when(locationHierarchyPolicy).validateParentChange(entity, null, parent);

        assertThrows(DomainException.class,
                () -> stockLocationAdminService.updateLocationWithResponse("RAYON-A", null, null, null, null, ""));

        assertEquals(parent, entity.getParent());
        verify(locationHierarchyPolicy).validateParentChange(entity, null, parent);
        verify(stockLocationRepository, never()).save(entity);
    }

    @Test
    void updateLocationWithNullParentCodeShouldKeepExistingParent() {
        StockLocationJpa parent = new StockLocationJpa();
        parent.setId("parent-1");
        parent.setCode("MAGASIN");

        StockLocationJpa entity = new StockLocationJpa();
        entity.setId("loc-1");
        entity.setCode("RAYON-A");
        entity.setLabel("Rayon A");
        entity.setParent(parent);

        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(java.util.Optional.of(entity));
        when(stockBalanceRepository.aggregateStockByLocationAndProduct()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByFromLocationCode()).thenReturn(List.of());
        when(stockMovementRepository.countGroupedByToLocationCode()).thenReturn(List.of());

        stockLocationAdminService.updateLocationWithResponse("RAYON-A", "Rayon A v2", null, null, null, null);

        assertEquals(parent, entity.getParent());
        verify(stockLocationRepository, never()).findByCode("MAGASIN");
    }

    @Test
    void updateLocation_withNewParent_invokesHierarchyPolicy() {
        StockLocationJpa parent = new StockLocationJpa();
        parent.setId("parent-2");
        parent.setCode("MAGASIN-2");

        StockLocationJpa entity = new StockLocationJpa();
        entity.setId("loc-1");
        entity.setCode("RAYON-A");

        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(java.util.Optional.of(entity));
        when(stockLocationRepository.findByCode("MAGASIN-2")).thenReturn(java.util.Optional.of(parent));

        stockLocationAdminService.updateLocation("RAYON-A", "Rayon A", null, null, null, "MAGASIN-2");

        verify(locationHierarchyPolicy).validateParentChange(entity, parent, null);
        assertEquals(parent, entity.getParent());
    }

    @Test
    void updateLocation_emptyParentCodeRejectsNonRootDetachment() {
        StockLocationJpa parent = new StockLocationJpa();
        parent.setId("parent-1");
        parent.setCode("MAGASIN");

        StockLocationJpa entity = new StockLocationJpa();
        entity.setId("loc-1");
        entity.setCode("RAYON-A");
        entity.setKind(LocationKind.DEPARTMENT);
        entity.setParent(parent);

        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(java.util.Optional.of(entity));
        doThrow(new DomainException("parent obligatoire"))
                .when(locationHierarchyPolicy).validateParentChange(entity, null, parent);

        assertThrows(DomainException.class,
                () -> stockLocationAdminService.updateLocation("RAYON-A", "Rayon A", null, null, null, ""));

        assertEquals(parent, entity.getParent());
        verify(locationHierarchyPolicy).validateParentChange(entity, null, parent);
        verify(stockLocationRepository, never()).save(entity);
    }

    @Test
    void updateLocation_selfParent_throws_withoutCallingPolicy() {
        StockLocationJpa entity = new StockLocationJpa();
        entity.setId("loc-1");
        entity.setCode("RAYON-A");

        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(java.util.Optional.of(entity));

        assertThrows(IllegalArgumentException.class,
                () -> stockLocationAdminService.updateLocation("RAYON-A", "Rayon A", null, null, null, "RAYON-A"));

        verify(locationHierarchyPolicy, never()).validateParentChange(any(), any(), any());
    }

    @Test
    void updateLocation_rejectsActivationUnderInactiveParent() {
        StockLocationJpa parent = new StockLocationJpa();
        parent.setId("parent-inactive");
        parent.setCode("RAYON-PARENT");
        parent.setActive(false);

        StockLocationJpa child = new StockLocationJpa();
        child.setId("child-inactive");
        child.setCode("RAYON-CHILD");
        child.setKind(LocationKind.DEPARTMENT);
        child.setActive(false);
        child.setParent(parent);
        when(stockLocationRepository.findByCode("RAYON-CHILD")).thenReturn(java.util.Optional.of(child));

        assertThrows(DomainException.class,
                () -> stockLocationAdminService.updateLocation("RAYON-CHILD", null, true, null));

        assertFalse(child.getActive());
        verify(stockLocationRepository, never()).save(child);
    }

    @Test
    void updateLocation_rejectsMoveThatWouldExceedMaximumSubtreeDepth() {
        StockLocationJpa root = new StockLocationJpa();
        root.setId("root");
        root.setCode("MAGASIN");
        root.setType(LocationType.STORE);
        root.setKind(LocationKind.ROOT);
        root.setActive(true);

        StockLocationJpa targetParent = new StockLocationJpa();
        targetParent.setId("target-parent");
        targetParent.setCode("RAYON-B");
        targetParent.setKind(LocationKind.DEPARTMENT);
        targetParent.setActive(true);
        targetParent.setParent(root);

        StockLocationJpa moving = new StockLocationJpa();
        moving.setId("moving");
        moving.setCode("RAYON-A");
        moving.setKind(LocationKind.DEPARTMENT);
        moving.setActive(true);
        moving.setParent(root);

        StockLocationJpa child = new StockLocationJpa();
        child.setId("storage-child");
        child.setCode("RAYON-A-STORAGE");
        child.setKind(LocationKind.STORAGE_AREA);
        child.setActive(true);
        child.setParent(moving);

        when(stockLocationRepository.findByCode("RAYON-A")).thenReturn(java.util.Optional.of(moving));
        when(stockLocationRepository.findByCode("RAYON-B")).thenReturn(java.util.Optional.of(targetParent));
        when(stockLocationRepository.findByParent_Code("RAYON-A")).thenReturn(List.of(child));

        assertThrows(DomainException.class,
                () -> stockLocationAdminService.updateLocation("RAYON-A", null, null, null, null, "RAYON-B"));

        assertEquals(root, moving.getParent());
        verify(stockLocationRepository, never()).save(moving);
    }

    private ProductJpa jpaWithStock(String id, String sku, String location, BigDecimal quantity) {
        ProductJpa jpa = new ProductJpa();
        jpa.setId(id);
        jpa.setSku(sku);
        jpa.setNom("Produit " + sku);
        jpa.setActif(true);
        jpa.setBaseUnit("piece");
        jpa.setUnitSystem("piece");
        return jpa;
    }
}

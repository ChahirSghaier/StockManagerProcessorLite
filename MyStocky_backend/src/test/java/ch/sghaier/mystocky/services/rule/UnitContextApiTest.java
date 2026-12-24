package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.rule.ClientProfile;
import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import ch.sghaier.mystocky.services.IProduitService;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("UnitContext API â€” Endpoint /products/{id}/unit-context")
class UnitContextApiTest {

    @Mock
    private IProduitService produitService;

    @Mock
    private ClientProfileResolver clientProfileResolver;

    @Mock
    private JpaInvoiceLineRepository lineRepo;

    private ProductContextResolver resolver;

    private ProductUnitHierarchyResponse baseHierarchy;

    @BeforeEach
    void setUp() {
        resolver = new ProductContextResolver(
                produitService,
                new DefaultUnitOverlay(new RuleOverlayServiceImpl()),
                new DefaultPricingOverlay(),
                new DefaultDiscountOverlay(),
                new DefaultStockOverlay(new DefaultReservationService(lineRepo)),
                new ChannelProfileResolver(),
                clientProfileResolver
        );
        baseHierarchy = ProductUnitHierarchyResponse.builder()
                .baseUnit("piece")
                .availableUnits(List.of("piece", "carton", "palette"))
                .salesAllowedUnits(List.of("piece", "carton", "palette"))
                .defaultSaleUnit("carton")
                .build();
    }

    @Nested
    @DisplayName("Requete sans contexte")
    class DefaultRequest {

        @Test
        @DisplayName("Sans client, sans canal, sans stock â†’ regles produit brutes")
        void noContext() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);

            EffectiveUnitRules result = resolver.resolve("prod-1", null, null, null);

            assertEquals(List.of("piece", "carton", "palette"), result.allowedUnits());
            assertEquals("carton", result.defaultUnit());
            assertFalse(result.lockedUnit());
            assertFalse(result.stockLimitedMode());
        }
    }

    @Nested
    @DisplayName("Requete avec canal POS")
    class PosRequest {

        @Test
        @DisplayName("POS â†’ changement d'unité autorisé, defaultUnit = produit")
        void posAllowsUnitSelection() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);

            EffectiveUnitRules result = resolver.resolve("prod-1", null, "POS", null);

            assertFalse(result.lockedUnit());
            assertEquals("carton", result.defaultUnit());
        }
    }

    @Nested
    @DisplayName("Requete avec client et stock")
    class ClientAndStockRequest {

        @Test
        @DisplayName("Client restreint + stock filtre")
        void clientAndStock() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);
            when(clientProfileResolver.resolve("CL-001"))
                    .thenReturn(new ClientProfile("CL-001", List.of("piece", "carton"), null, false));

            EffectiveUnitRules result = resolver.resolve(
                    "prod-1", "CL-001", null,
                    Map.of("piece", 5, "carton", 0, "palette", 0)
            );

            assertEquals(List.of("piece"), result.allowedUnits());
            assertEquals("piece", result.defaultUnit());
            assertTrue(result.stockLimitedMode());
        }
    }
}

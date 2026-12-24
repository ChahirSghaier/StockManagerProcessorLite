package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.produit.MoneyV2PriceDto;
import ch.sghaier.mystocky.dto.produit.MoneyV2PricingRequest;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingCommand;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingResult;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.test.context.support.WithMockUser;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = MoneyV2ProductPricingController.class)
@AutoConfigureMockMvc(addFilters = false)
class MoneyV2ProductPricingControllerHttpTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;

    @MockBean private MoneyV2ProductPricingUseCase pricingUseCase;
    @MockBean private JwtTokenProvider jwtTokenProvider;
    @MockBean private CurrentUserProvider currentUserProvider;
    @MockBean private IntentLogService intentLogService;

    @Test
    @WithMockUser(roles = "ADMIN")
    void getAndLegacyPutMapThroughTheApplicationUseCase() throws Exception {
        MoneyV2ProductPricingResult result = result();
        when(pricingUseCase.read(new ProductId("p-1"))).thenReturn(result);
        when(pricingUseCase.execute(org.mockito.ArgumentMatchers.any(MoneyV2ProductPricingCommand.class)))
                .thenReturn(result);
        MoneyV2PricingRequest legacyReplacement = new MoneyV2PricingRequest(
                new MoneyV2PriceDto("9007199254740993", "TND", 3, "HT", "money-scale-v1"),
                new MoneyV2PriceDto("10000", "TND", 3, "TTC", "money-scale-v1"));

        mockMvc.perform(get("/api/produits/p-1/pricing-v2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.purchaseReferenceHt.amountMinor").value("9007199254740993"))
                .andExpect(jsonPath("$.purchaseReferenceHt.amountMinor").isString())
                .andExpect(jsonPath("$.historicalLegacy.purchaseBasis").value("LEGACY_UNKNOWN"))
                .andExpect(jsonPath("$.historicalLegacy.saleBasis").value("LEGACY_UNKNOWN"))
                .andExpect(jsonPath("$.saleHtProjection.appliedTaxRate").value("0.19"))
                .andExpect(jsonPath("$.saleHtProjection.roundingMode").value("HALF_UP"));

        mockMvc.perform(put("/api/produits/p-1/pricing-v2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(legacyReplacement)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.saleReferenceTtc.priceBasis").value("TTC"));

        verify(pricingUseCase).read(new ProductId("p-1"));
        verify(pricingUseCase).execute(new MoneyV2ProductPricingCommand(new ProductId("p-1"),
                PriceMutation.set(new Money(BigDecimal.valueOf(9007199254740993L, 3),
                        new Currency("TND"), PriceBasis.HT)),
                PriceMutation.set(new Money(BigDecimal.valueOf(10000L, 3),
                        new Currency("TND"), PriceBasis.TTC))));
    }

    @Test
    void explicitMutationRequestDistinguishesKeepSetZeroAndNull() throws Exception {
        when(pricingUseCase.execute(org.mockito.ArgumentMatchers.any(MoneyV2ProductPricingCommand.class)))
                .thenReturn(result());
        String request = """
                {"mutations":{
                  "purchaseReferenceHt":{"operation":"KEEP"},
                  "saleReferenceTtc":{"operation":"SET","value":{
                    "amountMinor":"0","currencyCode":"TND","currencyScale":3,
                    "priceBasis":"TTC","scalePolicyVersion":"money-scale-v1"}}
                }}
                """;

        mockMvc.perform(put("/api/produits/p-1/pricing-v2")
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk());
        verify(pricingUseCase).execute(new MoneyV2ProductPricingCommand(new ProductId("p-1"),
                PriceMutation.keep(), PriceMutation.set(new Money(BigDecimal.ZERO.setScale(3),
                new Currency("TND"), PriceBasis.TTC))));

        String explicitNull = "{\"mutations\":{\"purchaseReferenceHt\":null}}";
        mockMvc.perform(put("/api/produits/p-1/pricing-v2")
                        .contentType(MediaType.APPLICATION_JSON).content(explicitNull))
                .andExpect(status().isBadRequest());
        verify(pricingUseCase, never()).execute(new MoneyV2ProductPricingCommand(new ProductId("p-1"),
                PriceMutation.keep(), PriceMutation.keep()));
    }

    @Test
    void putRejectsMinorUnitsSentAsJsonNumber() throws Exception {
        String request = """
                {
                  "purchaseReferenceHt": {
                    "amountMinor": 9007199254740993,
                    "currencyCode": "TND",
                    "currencyScale": 3,
                    "priceBasis": "HT",
                    "scalePolicyVersion": "money-scale-v1"
                  },
                  "saleReferenceTtc": {
                    "amountMinor": "10000",
                    "currencyCode": "TND",
                    "currencyScale": 3,
                    "priceBasis": "TTC",
                    "scalePolicyVersion": "money-scale-v1"
                  }
                }
                """;

        mockMvc.perform(put("/api/produits/p-1/pricing-v2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isBadRequest());
    }

    private MoneyV2ProductPricingResult result() {
        Currency tnd = new Currency("TND");
        ProductPricing pricing = new ProductPricing(tnd,
                Optional.of(new Money(BigDecimal.valueOf(9007199254740993L, 3), tnd, PriceBasis.HT)),
                Optional.of(new Money(new BigDecimal("10.000"), tnd, PriceBasis.TTC)),
                Map.of(), Map.of(), new BigDecimal("0.19"), true);
        ProductPricing legacy = ProductPricing.legacy("TND", new BigDecimal("2.500"),
                new BigDecimal("4.000"), Map.of(), Map.of(), new BigDecimal("0.19"), true);
        return new MoneyV2ProductPricingResult(2, pricing, legacy,
                new MoneyV2ProductPricingResult.SaleTaxProjection(
                        new Money(new BigDecimal("8.403"), tnd, PriceBasis.HT),
                        new BigDecimal("0.19"), "HALF_UP", new BigDecimal("10.000"), true));
    }
}

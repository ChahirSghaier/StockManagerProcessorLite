package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertNull;

class PricingInfoPatchCharacterizationTest {
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void omittedAndExplicitNullPriceFieldsHaveTheSameDtoRepresentation() throws Exception {
        PricingInfoRequest omitted = objectMapper.readValue("{}", PricingInfoRequest.class);
        PricingInfoRequest explicitNull = objectMapper.readValue(
                "{\"prixAchat\":null,\"prixVente\":null}", PricingInfoRequest.class);

        assertNull(omitted.getPrixAchat());
        assertNull(explicitNull.getPrixAchat());
        assertNull(omitted.getPrixVente());
        assertNull(explicitNull.getPrixVente());
    }
}

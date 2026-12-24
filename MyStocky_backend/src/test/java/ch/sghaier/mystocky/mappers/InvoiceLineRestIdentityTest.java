package ch.sghaier.mystocky.mappers;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.sales.api.rest.InvoiceRequestCommandMapper;
import ch.sghaier.mystocky.services.facture.FactureMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

class InvoiceLineRestIdentityTest {
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void responseExposesPersistentLineIdAndRetainsFlattenedLineFields() {
        LigneFacture line = LigneFacture.builder()
                .id(321L)
                .produitId("product-1")
                .nomProduit("Produit")
                .build();

        JsonNode jsonLines = objectMapper.valueToTree(FactureMapper.toResponse(
                Facture.builder().id("invoice-1").lignes(List.of(line)).build()).getLignes());

        JsonNode responseLine = jsonLines.get(0);
        assertEquals(321L, responseLine.path("lineId").asLong());
        assertEquals("product-1", responseLine.path("produitId").asText());
        assertFalse(responseLine.has("id"));
    }

    @Test
    void requestDtoDeserializesPersistentLineIdSeparately() throws Exception {
        LigneFactureRequest request = objectMapper.readValue(
                "{\"lineId\":456,\"nomProduit\":\"Produit\",\"quantite\":1,\"prixUnitaire\":2}",
                LigneFactureRequest.class);

        assertEquals(456L, request.getLineId());
    }

    @Test
    void requestLineIdReachesDomainForOwnershipValidation() {
        LigneFactureRequest line = LigneFactureRequest.builder()
                .lineId(789L)
                .nomProduit("Produit")
                .quantite(1d)
                .build();
        CreateFactureRequest request = CreateFactureRequest.builder()
                .lignes(List.of(line))
                .build();

        var command = new InvoiceRequestCommandMapper().toUpdateCommand("invoice-1", request, "actor-1");

        assertEquals(789L, line.getLineId());
        assertEquals(789L, command.changes().getLignes().get(0).getId());
    }

    @Test
    void newLineRequestCanOmitPersistentId() {
        LigneFactureRequest request = LigneFactureRequest.builder()
                .nomProduit("Nouvelle ligne")
                .quantite(1d)
                .build();

        assertNull(request.getLineId());
    }
}

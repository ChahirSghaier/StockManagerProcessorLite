package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProduitImageResponse {
    @JsonProperty("id")
    private String id;

    @JsonProperty("produitId")
    private String produitId;

    @JsonProperty("fileName")
    private String fileName;

    @JsonProperty("contentType")
    private String contentType;

    @JsonProperty("sizeBytes")
    private long sizeBytes;

    @JsonProperty("uploadedAt")
    private LocalDateTime uploadedAt;
}


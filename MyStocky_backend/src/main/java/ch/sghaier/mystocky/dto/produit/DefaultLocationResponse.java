package ch.sghaier.mystocky.dto.produit;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class DefaultLocationResponse {
    private String code;
    private String label;
    private String type;
    private int displayOrder;
}

package ch.sghaier.mystocky.dto.produit;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class LocationTreeResponse {
    private String id;
    private String code;
    private String label;
    private String type;
    private String kind;
    private boolean active;
    private int displayOrder;
    private List<LocationTreeResponse> children;
}

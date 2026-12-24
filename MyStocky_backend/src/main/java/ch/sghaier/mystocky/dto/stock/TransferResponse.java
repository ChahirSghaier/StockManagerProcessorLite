package ch.sghaier.mystocky.dto.stock;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class TransferResponse {
    private String transferId;
    private String status;
    private String fromLocationCode;
    private String toLocationCode;
    private List<TransferItemResponse> items;
}

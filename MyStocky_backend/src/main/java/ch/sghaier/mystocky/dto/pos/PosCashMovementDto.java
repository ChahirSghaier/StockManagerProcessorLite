package ch.sghaier.mystocky.dto.pos;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosCashMovementDto {
    private String id;

    @NotBlank(message = "Type mouvement obligatoire")
    private String type;

    @DecimalMin(value = "0.00", message = "Montant mouvement invalide")
    private BigDecimal amount;

    private String factureId;
    private String reference;
    private LocalDateTime createdAt;
}

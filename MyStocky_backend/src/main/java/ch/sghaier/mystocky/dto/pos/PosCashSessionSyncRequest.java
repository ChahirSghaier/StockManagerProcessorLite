package ch.sghaier.mystocky.dto.pos;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosCashSessionSyncRequest {
    @NotBlank(message = "Identifiant session obligatoire")
    @JsonAlias("sessionId")
    private String id;

    private String cashRegisterId;
    private String cashRegisterCode;
    private String cashRegisterName;
    private String siteId;
    private String deviceType;

    @NotNull(message = "Date ouverture obligatoire")
    private LocalDateTime openedAt;

    private LocalDateTime closedAt;

    @NotNull(message = "Fond de caisse obligatoire")
    @DecimalMin(value = "0.00", message = "Fond de caisse invalide")
    private BigDecimal openingCash;

    @DecimalMin(value = "0.00", message = "Cash compte invalide")
    private BigDecimal countedCash;

    private String closeNote;

    @Size(max = 500, message = "Maximum 500 mouvements par session")
    @Builder.Default
    private List<@Valid PosCashMovementDto> movements = new ArrayList<>();
}

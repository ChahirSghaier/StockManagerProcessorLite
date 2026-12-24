package ch.sghaier.mystocky.dto.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminCompanyRequest {

    @NotBlank(message = "companyName is required")
    @Size(min = 2, max = 120)
    private String companyName;

    private String storeName;
    private String address;
    private String phone;
    private String email;
    private String country;
    private String currency;
    private String language;
    private BigDecimal vatRate;
}

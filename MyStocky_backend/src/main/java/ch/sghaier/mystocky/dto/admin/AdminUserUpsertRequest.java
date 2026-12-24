package ch.sghaier.mystocky.dto.admin;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminUserUpsertRequest {

    @NotBlank(message = "username est obligatoire")
    @Size(min = 3, max = 40, message = "username doit contenir entre 3 et 40 caracteres")
    private String username;

    @NotBlank(message = "email est obligatoire")
    @Email(message = "email invalide")
    private String email;

    @NotBlank(message = "fullName est obligatoire")
    @Size(min = 3, max = 120, message = "fullName doit contenir entre 3 et 120 caracteres")
    private String fullName;

    @Size(min = 6, max = 100, message = "password doit contenir entre 6 et 100 caracteres")
    private String password;

    @NotBlank(message = "role est obligatoire")
    private String role;

    @NotBlank(message = "status est obligatoire")
    private String status;

    private String gender;

    private String preferredLanguage;
}

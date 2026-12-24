package ch.sghaier.mystocky.dto.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminUserResponse {
    private String id;
    private String username;
    private String email;
    private String fullName;
    private String role;
    private String status;
    private String gender;
    private String preferredLanguage;
    private LocalDateTime createdAt;
    private LocalDateTime lastLogin;
}

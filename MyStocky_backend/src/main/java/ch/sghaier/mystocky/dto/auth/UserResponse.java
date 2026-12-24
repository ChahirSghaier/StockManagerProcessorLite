package ch.sghaier.mystocky.dto.auth;

import ch.sghaier.mystocky.entities.users.UserRole;
import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class UserResponse {
    private String id;
    private String fullName;
    private UserRole role;
}

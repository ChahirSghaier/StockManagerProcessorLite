package ch.sghaier.mystocky.dto.auth;

import lombok.Data;
import lombok.AllArgsConstructor;

@Data
@AllArgsConstructor
public class LoginRequest {
    private String username;
    private String password;
}


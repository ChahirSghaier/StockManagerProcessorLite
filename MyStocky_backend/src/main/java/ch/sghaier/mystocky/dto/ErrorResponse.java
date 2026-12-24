package ch.sghaier.mystocky.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.Map;

@Data
@NoArgsConstructor
@Builder
@AllArgsConstructor
public class ErrorResponse {
    public ErrorResponse(String message){
        this.message=message;
    }
    private String error;      // <- ici le nom correct
    private String message;
    private int status;
    private LocalDateTime timestamp;
    private String path;
    private Map<String, Object> details;
}

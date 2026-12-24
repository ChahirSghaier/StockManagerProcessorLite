package ch.sghaier.mystocky.exception;

import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@AllArgsConstructor
public class ApiError {
    private int status;
    private String message;
    private LocalDateTime timestamp;
    /** Machine-readable error code, e.g. PRODUCT_SKU_ALREADY_EXISTS */
    private String code;
    /** Field that caused the error, e.g. "sku" */
    private String field;

    /** Backwards-compatible constructor (code and field default to null). */
    public ApiError(int status, String message, LocalDateTime timestamp) {
        this(status, message, timestamp, null, null);
    }
}

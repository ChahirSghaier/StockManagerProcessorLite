package ch.sghaier.mystocky.exception;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;

@Data
@AllArgsConstructor
@EqualsAndHashCode(callSuper = false)

public class MyStockyException extends RuntimeException {
    private static final long serialVersionUID = 1L;
    private String code;
    private int httpStatus;

    public MyStockyException(String message, String code, int httpStatus) {
        super(message);
        this.code = code;
        this.httpStatus = httpStatus;
    }

}

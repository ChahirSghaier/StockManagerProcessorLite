package ch.sghaier.mystocky.dto.pos;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class AgentDailySessionRequest {

    /** Note optionnelle (ex : clôture) */
    private String closeNote;

    /** ID de session caisse Premium à lier (null si Standard) */
    private String linkedCashSessionId;
}

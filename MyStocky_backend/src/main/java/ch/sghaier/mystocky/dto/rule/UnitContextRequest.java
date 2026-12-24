package ch.sghaier.mystocky.dto.rule;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UnitContextRequest {

    @JsonProperty("clientId")
    private String clientId;

    @JsonProperty("channel")
    private String channel;

    @JsonProperty("stockByUnit")
    private Map<String, Integer> stockByUnit;
}

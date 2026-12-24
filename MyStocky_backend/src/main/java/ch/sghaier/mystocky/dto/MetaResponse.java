package ch.sghaier.mystocky.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.time.LocalDateTime;

/**
 * Métadonnées de la response
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MetaResponse implements Serializable {
    private static final long serialVersionUID = 1L;

    @JsonProperty("version")
    private String version; // "1.0.0"

    @JsonProperty("timestamp")
    private LocalDateTime timestamp;

    @JsonProperty("environnement")
    private String environnement; // "PRODUCTION", "DEV"

    @JsonProperty("nombreRequete")
    private Long nombreRequete; // Depuis le démarrage

    @JsonProperty("tempsExecution")
    private Long tempsExecution; // Temps de génération en ms

    @JsonProperty("cacheHit")
    private Boolean cacheHit; // Si données du cache

    @JsonProperty("utilisateurConnecte")
    private String utilisateurConnecte;
}

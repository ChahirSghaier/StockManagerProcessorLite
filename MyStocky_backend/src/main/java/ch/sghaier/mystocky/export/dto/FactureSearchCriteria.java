package ch.sghaier.mystocky.export.dto;

import ch.sghaier.mystocky.entities.facture.FactureStatus;
import lombok.Data;

import java.time.LocalDate;

@Data
public class FactureSearchCriteria {

    private LocalDate dateDebut;
    private LocalDate dateFin;
    private FactureStatus statut;

}

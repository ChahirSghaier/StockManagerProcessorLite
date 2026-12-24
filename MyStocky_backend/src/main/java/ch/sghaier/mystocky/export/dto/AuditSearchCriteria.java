package ch.sghaier.mystocky.export.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditSearchCriteria {

    private LocalDate dateDebut;
    private LocalDate dateFin;

    private String action;
    private String entityType;
    private String userId;
    private String status;
    private String q;

    private Integer limit;
    private Integer page;
    private Integer pageSize;
}

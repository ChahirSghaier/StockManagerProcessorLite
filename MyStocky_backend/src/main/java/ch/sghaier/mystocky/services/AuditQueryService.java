package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAuditLogRepository;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.audit.AuditLogResponse;
import ch.sghaier.mystocky.export.dto.AuditSearchCriteria;
import ch.sghaier.mystocky.mappers.AuditLogMapper;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AuditQueryService {

    private static final int DEFAULT_LIMIT = 200;
    private static final int MAX_LIMIT = 5000;
    private static final int DEFAULT_PAGE_SIZE = 50;
    private static final int MAX_PAGE_SIZE = 200;

    private final JpaAuditLogRepository jpaAuditLogRepository;
    private final AuditLogMapper auditLogMapper;

    public List<AuditLogJpa> search(AuditSearchCriteria criteria) {
        AuditSearchCriteria safe = criteria == null ? new AuditSearchCriteria() : criteria;
        int limit = sanitizeLimit(safe.getLimit());
        Specification<AuditLogJpa> spec = buildSpecification(safe);
        List<AuditLogJpa> results = jpaAuditLogRepository.findAll(
                spec, Sort.by(Sort.Direction.DESC, "timestamp")
        );
        if (results.size() > limit) {
            results = results.subList(0, limit);
        }
        return results;
    }

    public PagedResponse<AuditLogResponse> searchPage(AuditSearchCriteria criteria) {
        AuditSearchCriteria safe = criteria == null ? new AuditSearchCriteria() : criteria;
        int page = sanitizePage(safe.getPage());
        int pageSize = sanitizePageSize(safe.getPageSize());
        Specification<AuditLogJpa> spec = buildSpecification(safe);
        Page<AuditLogJpa> resultPage = jpaAuditLogRepository.findAll(
                spec,
                PageRequest.of(page, pageSize, Sort.by(Sort.Direction.DESC, "timestamp"))
        );
        Page<AuditLogResponse> dtoPage = resultPage.map(auditLogMapper::toResponse);
        int totalPages = resultPage.getTotalPages();
        return PagedResponse.<AuditLogResponse>builder()
                .content(dtoPage.getContent())
                .page(page)
                .pageSize(pageSize)
                .totalElements(resultPage.getTotalElements())
                .totalPages(totalPages)
                .hasNext(resultPage.hasNext())
                .hasPrevious(resultPage.hasPrevious())
                .build();
    }

    private Specification<AuditLogJpa> buildSpecification(AuditSearchCriteria criteria) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            addDatePredicate(predicates, root, cb, criteria.getDateDebut(), criteria.getDateFin());
            addExactIgnoreCase(predicates, root, cb, "action", criteria.getAction());
            addExactIgnoreCase(predicates, root, cb, "entityType", criteria.getEntityType());
            addExactIgnoreCase(predicates, root, cb, "userId", criteria.getUserId());
            addExactIgnoreCase(predicates, root, cb, "status", criteria.getStatus());
            addSearchPredicate(predicates, root, cb, criteria.getQ());
            if (predicates.isEmpty()) {
                return cb.conjunction();
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private void addDatePredicate(
            List<Predicate> predicates,
            jakarta.persistence.criteria.Root<?> root,
            jakarta.persistence.criteria.CriteriaBuilder cb,
            LocalDate dateDebut,
            LocalDate dateFin
    ) {
        if (dateDebut == null && dateFin == null) {
            return;
        }
        LocalDate startDate = dateDebut != null ? dateDebut : LocalDate.now().minusMonths(1);
        LocalDate endDate = dateFin != null ? dateFin : LocalDate.now();
        if (endDate.isBefore(startDate)) {
            throw new IllegalArgumentException("dateFin doit etre superieure ou egale a dateDebut");
        }
        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.plusDays(1).atStartOfDay().minusNanos(1);
        predicates.add(cb.between(root.get("timestamp"), start, end));
    }

    private void addExactIgnoreCase(
            List<Predicate> predicates,
            jakarta.persistence.criteria.Root<?> root,
            jakarta.persistence.criteria.CriteriaBuilder cb,
            String field,
            String value
    ) {
        if (!StringUtils.hasText(value)) {
            return;
        }
        predicates.add(cb.equal(cb.lower(root.get(field)), value.trim().toLowerCase()));
    }

    private void addSearchPredicate(
            List<Predicate> predicates,
            jakarta.persistence.criteria.Root<?> root,
            jakarta.persistence.criteria.CriteriaBuilder cb,
            String search
    ) {
        if (!StringUtils.hasText(search)) {
            return;
        }
        String pattern = "%" + search.trim().toLowerCase() + "%";
        List<Predicate> orPredicates = new ArrayList<>();
        orPredicates.add(cb.like(cb.lower(root.get("action")), pattern));
        orPredicates.add(cb.like(cb.lower(root.get("entityType")), pattern));
        orPredicates.add(cb.like(cb.lower(root.get("entityId")), pattern));
        orPredicates.add(cb.like(cb.lower(root.get("userId")), pattern));
        orPredicates.add(cb.like(cb.lower(root.get("details")), pattern));
        orPredicates.add(cb.like(cb.lower(root.get("status")), pattern));
        predicates.add(cb.or(orPredicates.toArray(Predicate[]::new)));
    }

    private int sanitizeLimit(Integer value) {
        if (value == null) {
            return DEFAULT_LIMIT;
        }
        return Math.max(1, Math.min(value, MAX_LIMIT));
    }

    private int sanitizePage(Integer value) {
        if (value == null) {
            return 0;
        }
        return Math.max(0, value);
    }

    private int sanitizePageSize(Integer value) {
        if (value == null) {
            return DEFAULT_PAGE_SIZE;
        }
        return Math.max(1, Math.min(value, MAX_PAGE_SIZE));
    }
}

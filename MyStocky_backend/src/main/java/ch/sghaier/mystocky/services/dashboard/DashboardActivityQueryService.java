package ch.sghaier.mystocky.services.dashboard;

import ch.sghaier.mystocky.dto.dashboard.ActivityDTO;
import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAuditLogRepository;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DashboardActivityQueryService {

    private final JpaAuditLogRepository activityRepository;

    public List<ActivityDTO> getRecentActivities(int limit) {
        return activityRepository
                .findAll(PageRequest.of(0, limit, Sort.by(Sort.Direction.DESC, "timestamp")))
                .getContent()
                .stream()
                .map(this::mapToActivityDTO)
                .collect(Collectors.toList());
    }

    private ActivityDTO mapToActivityDTO(AuditLogJpa activity) {
        return ActivityDTO.builder()
                .id(activity.getId())
                .type(activity.getEntityType())
                .description(LocationDisplayHelper.replaceCodesByLabels(activity.getDetails()))
                .timestamp(activity.getTimestamp())
                .user(activity.getUserId())
                .status(activity.getAction())
                .build();
    }
}

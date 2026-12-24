package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.dashboard.DashboardEstimativePlanResponse;
import ch.sghaier.mystocky.dto.dashboard.DashboardResponse;

public interface IDashboardService {

    DashboardResponse getDashboardData(String period);

    default DashboardResponse getDashboardData() {
        return getDashboardData(null);
    }

    DashboardResponse getStatistics(String period);

    default DashboardResponse getStatistics() {
        return getStatistics(null);
    }

    DashboardResponse getRecentActivities(int limit);

    DashboardEstimativePlanResponse getEstimativePlan(int horizonMonths);
}

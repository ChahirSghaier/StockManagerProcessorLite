package ch.sghaier.mystocky.security;

import ch.sghaier.mystocky.services.SetupStateService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import org.springframework.core.annotation.Order;

@Slf4j
@Order(-200)
public class SetupCompletionFilter extends OncePerRequestFilter {

    private final SetupStateService setupStateService;

    public SetupCompletionFilter(SetupStateService setupStateService) {
        this.setupStateService = setupStateService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        return path.startsWith("/api/setup/")
                || path.startsWith("/api/auth/")
                || path.equals("/error")
                || path.startsWith("/actuator/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        if (setupStateService == null || !setupStateService.isSetupCompleted()) {
            log.warn("Blocking request to {} — setup not completed", request.getRequestURI());
            response.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
            response.setContentType("application/json");
            response.getWriter().write("{\"error\":\"setup_not_completed\",\"message\":\"Application setup is not completed. Complete the setup wizard first.\"}");
            return;
        }
        filterChain.doFilter(request, response);
    }
}

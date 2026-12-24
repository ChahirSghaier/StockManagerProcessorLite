package ch.sghaier.mystocky.interceptor;


import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;


@Slf4j
@Component
public class AuditInterceptor implements HandlerInterceptor {

    @Override
    public boolean preHandle(HttpServletRequest request,
                             HttpServletResponse response,
                             Object handler) throws Exception {

        // Stocker IP et User-Agent pour audit
        String ipAddress = extractIpAddress(request);
        String userAgent = request.getHeader("User-Agent");

        // Stocker dans RequestContext
        request.setAttribute("auditIpAddress", ipAddress);
        request.setAttribute("auditUserAgent", userAgent);

        log.debug("Request from IP: {}", ipAddress);

        return true;
    }

    private String extractIpAddress(HttpServletRequest request) {
        String ipAddress = request.getHeader("X-Forwarded-For");
        if (ipAddress == null || ipAddress.isEmpty()) {
            ipAddress = request.getRemoteAddr();
        }
        return ipAddress;
    }
}

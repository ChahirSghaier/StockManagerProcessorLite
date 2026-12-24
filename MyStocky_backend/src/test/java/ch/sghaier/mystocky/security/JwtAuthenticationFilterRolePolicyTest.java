package ch.sghaier.mystocky.security;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.security.core.context.SecurityContextHolder;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class JwtAuthenticationFilterRolePolicyTest {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void jwtWithRetiredRoleDoesNotAuthenticate() throws Exception {
        JwtTokenProvider tokens = mock(JwtTokenProvider.class);
        when(tokens.validateToken("retired-token")).thenReturn(true);
        when(tokens.getUsernameFromToken("retired-token")).thenReturn("legacy");
        when(tokens.getRoleFromToken("retired-token")).thenReturn("CAISSIER");
        when(tokens.getUserIdFromToken("retired-token")).thenReturn("legacy-1");

        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(tokens);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer retired-token");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        org.junit.jupiter.api.Assertions.assertEquals(403, response.getStatus());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
        org.junit.jupiter.api.Assertions.assertNull(chain.getRequest());
        verify(tokens).getRoleFromToken("retired-token");
    }
}

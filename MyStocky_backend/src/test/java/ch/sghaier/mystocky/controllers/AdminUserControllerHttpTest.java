package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.admin.AdminUserResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.AdminUserService;
import ch.sghaier.mystocky.services.IntentLogService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AdminUserController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdminUserControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private AdminUserService adminUserService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private IntentLogService intentLogService;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    private AdminUserResponse createUser(String id, String username, String role, String status) {
        return AdminUserResponse.builder()
                .id(id)
                .username(username)
                .email(username + "@test.local")
                .fullName(username.toUpperCase())
                .role(role)
                .status(status)
                .createdAt(LocalDateTime.now())
                .build();
    }

    @Test
    void listUsersShouldReturnFlatListWhenNoPaginationParams() throws Exception {
        AdminUserResponse alice = createUser("1", "alice", "ADMIN", "active");
        AdminUserResponse bob = createUser("2", "bob", "AGENT", "active");
        Page<AdminUserResponse> page = new PageImpl<>(List.of(alice, bob), PageRequest.of(0, 20), 2);

        when(adminUserService.listUsers(any(), any(), any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/users"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].username").value("alice"))
                .andExpect(jsonPath("$.content[1].username").value("bob"))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.pageSize").value(20))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listUsersShouldReturnPagedResponseWhenPageProvided() throws Exception {
        AdminUserResponse user = createUser("1", "alice", "ADMIN", "active");
        Page<AdminUserResponse> page = new PageImpl<>(List.of(user), PageRequest.of(0, 20), 1);

        when(adminUserService.listUsers(any(), any(), any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/users?page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].username").value("alice"))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.pageSize").value(20))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.hasNext").value(false))
                .andExpect(jsonPath("$.hasPrevious").value(false));
    }

    @Test
    void listUsersShouldReturnSecondPage() throws Exception {
        AdminUserResponse alice = createUser("1", "alice", "ADMIN", "active");
        AdminUserResponse bob = createUser("2", "bob", "AGENT", "active");
        Page<AdminUserResponse> page = new PageImpl<>(List.of(bob), PageRequest.of(1, 1), 2);

        when(adminUserService.listUsers(any(), any(), any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/users?page=1&pageSize=1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].username").value("bob"))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.pageSize").value(1))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listUsersShouldSearch() throws Exception {
        AdminUserResponse user = createUser("1", "alice", "ADMIN", "active");
        Page<AdminUserResponse> page = new PageImpl<>(List.of(user), PageRequest.of(0, 20), 1);

        when(adminUserService.listUsers(eq("alice"), any(), any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/users?search=alice&page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].username").value("alice"))
                .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listUsersShouldSearchWithLegacyQParam() throws Exception {
        AdminUserResponse user = createUser("1", "alice", "ADMIN", "active");
        Page<AdminUserResponse> page = new PageImpl<>(List.of(user), PageRequest.of(0, 20), 1);

        when(adminUserService.listUsers(eq("alice"), any(), any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/users?q=alice&page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].username").value("alice"))
                .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listUsersShouldFilterByRole() throws Exception {
        AdminUserResponse user = createUser("1", "alice", "ADMIN", "active");
        Page<AdminUserResponse> page = new PageImpl<>(List.of(user), PageRequest.of(0, 20), 1);

        when(adminUserService.listUsers(any(), eq("ADMIN"), any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/users?role=ADMIN&page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].role").value("ADMIN"))
                .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listUsersShouldFilterByStatus() throws Exception {
        AdminUserResponse user = createUser("1", "alice", "ADMIN", "active");
        Page<AdminUserResponse> page = new PageImpl<>(List.of(user), PageRequest.of(0, 20), 1);

        when(adminUserService.listUsers(any(), any(), eq("active"), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/users?status=active&page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].status").value("active"))
                .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void getUserShouldReturnUserById() throws Exception {
        AdminUserResponse user = createUser("1", "alice", "ADMIN", "active");

        when(adminUserService.getUser("1")).thenReturn(user);

        mockMvc.perform(get("/api/admin/users/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("1"))
                .andExpect(jsonPath("$.username").value("alice"))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.status").value("active"));
    }

    @Test
    void listUsersShouldCombineFilters() throws Exception {
        AdminUserResponse user = createUser("1", "alice", "ADMIN", "active");
        Page<AdminUserResponse> page = new PageImpl<>(List.of(user), PageRequest.of(0, 20), 1);

        when(adminUserService.listUsers(eq("alice"), eq("ADMIN"), eq("active"), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/users?search=alice&role=ADMIN&status=active&page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].username").value("alice"))
                .andExpect(jsonPath("$.content[0].role").value("ADMIN"))
                .andExpect(jsonPath("$.content[0].status").value("active"))
                .andExpect(jsonPath("$.page").value(0));
    }
}

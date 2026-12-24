package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.crm.CustomerResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.CustomerInsightsService;
import ch.sghaier.mystocky.services.CustomerSegmentService;
import ch.sghaier.mystocky.services.CustomerService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = CustomerController.class)
@AutoConfigureMockMvc(addFilters = false)
class CustomerControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private CustomerService customerService;

    @MockBean
    private CustomerInsightsService insightsService;

    @MockBean
    private CustomerSegmentService segmentService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    private CustomerResponse customerResponse(Long id, String fullName, String code, boolean active) {
        return CustomerResponse.builder()
                .id(id)
                .fullName(fullName)
                .code(code)
                .active(active)
                .build();
    }

    @Test
    void searchPaged_withQuery_returnsPagedResults() throws Exception {
        CustomerResponse c1 = customerResponse(1L, "Ali Ben Salem", "C001", true);

        PagedResponse<CustomerResponse> page = PagedResponse.<CustomerResponse>builder()
                .content(List.of(c1))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(customerService.searchPaged(eq("ali"), eq(0), eq(10))).thenReturn(page);

        mockMvc.perform(get("/api/customers/search-paged")
                        .param("q", "ali")
                        .param("page", "0")
                        .param("pageSize", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].fullName").value("Ali Ben Salem"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void searchPaged_withEmptyQuery_returnsPagedResults() throws Exception {
        CustomerResponse c1 = customerResponse(2L, "Default Customer", "C002", true);

        PagedResponse<CustomerResponse> page = PagedResponse.<CustomerResponse>builder()
                .content(List.of(c1))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(customerService.searchPaged(eq(""), eq(0), eq(10))).thenReturn(page);

        mockMvc.perform(get("/api/customers/search-paged")
                        .param("q", "")
                        .param("page", "0")
                        .param("pageSize", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].fullName").value("Default Customer"));
    }

    @Test
    void searchPaged_defaultsToFirstPage() throws Exception {
        PagedResponse<CustomerResponse> empty = PagedResponse.<CustomerResponse>builder()
                .content(List.of())
                .page(0)
                .pageSize(10)
                .totalElements(0L)
                .totalPages(0)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(customerService.searchPaged(anyString(), eq(0), eq(10))).thenReturn(empty);

        mockMvc.perform(get("/api/customers/search-paged")
                        .param("q", "test"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
    }

    @Test
    void search_returnsPagedResults() throws Exception {
        CustomerResponse c1 = customerResponse(3L, "Legacy Customer", "C003", true);

        PagedResponse<CustomerResponse> page = PagedResponse.<CustomerResponse>builder()
                .content(List.of(c1))
                .page(0)
                .pageSize(20)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(customerService.searchPaged(eq("test"), eq(0), eq(20))).thenReturn(page);

        mockMvc.perform(get("/api/customers/search")
                        .param("q", "test"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].fullName").value("Legacy Customer"))
                .andExpect(jsonPath("$.totalElements").value(1));
    }
}

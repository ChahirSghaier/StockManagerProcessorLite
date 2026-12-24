package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.admin.AdminUserResponse;
import ch.sghaier.mystocky.dto.admin.AdminUserStatusRequest;
import ch.sghaier.mystocky.dto.admin.AdminUserUpsertRequest;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.AdminUserService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;



@RestController
@RequestMapping("/api/admin/users")
@RequiredArgsConstructor
public class AdminUserController {

    private final AdminUserService adminUserService;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<AdminUserResponse>> listUsers(
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "role", required = false) String role,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "page", required = false) Integer page,
            @RequestParam(value = "pageSize", required = false) Integer pageSize
    ) {
        String effectiveSearch = search != null ? search : query;

        int p = page != null ? page : 0;
        int ps = pageSize != null ? pageSize : 20;
        Pageable pageable = PageRequest.of(p, ps, Sort.by(Sort.Direction.DESC, "dateCreation"));
        Page<AdminUserResponse> resultPage = adminUserService.listUsers(effectiveSearch, role, status, pageable);
        PagedResponse<AdminUserResponse> paged = PagedResponse.<AdminUserResponse>builder()
            .content(resultPage.getContent())
            .page(resultPage.getNumber())
            .pageSize(resultPage.getSize())
            .totalElements(resultPage.getTotalElements())
            .totalPages(resultPage.getTotalPages())
            .hasNext(resultPage.hasNext())
            .hasPrevious(resultPage.hasPrevious())
            .build();
        return ResponseEntity.ok(paged);
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<AdminUserResponse> getUser(@PathVariable("id") String userId) {
        return ResponseEntity.ok(adminUserService.getUser(userId));
    }

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<AdminUserResponse> createUser(@RequestBody @Valid AdminUserUpsertRequest request) {
        String actorUserId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminUserService.createUser(request, actorUserId));
    }

    @PutMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<AdminUserResponse> updateUser(
            @PathVariable("id") String userId,
            @RequestBody @Valid AdminUserUpsertRequest request
    ) {
        String actorUserId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(adminUserService.updateUser(userId, request, actorUserId));
    }

    @PatchMapping("/{id}/status")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<AdminUserResponse> updateStatus(
            @PathVariable("id") String userId,
            @RequestBody @Valid AdminUserStatusRequest request
    ) {
        String actorUserId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(adminUserService.updateStatus(userId, request.getStatus(), request.getActive(), actorUserId));
    }

    @DeleteMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> deleteUser(@PathVariable("id") String userId) {
        String actorUserId = currentUserProvider.getCurrentUserId();
        adminUserService.deleteUser(userId, actorUserId);
        return ResponseEntity.noContent().build();
    }
}

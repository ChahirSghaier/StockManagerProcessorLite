package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.dto.admin.AdminCompanyRequest;
import ch.sghaier.mystocky.dto.setup.CompanySetupResponse;
import ch.sghaier.mystocky.services.CompanyService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/company")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminCompanyController {

    private final CompanyService companyService;

    @GetMapping
    @Intent(IntentType.ADMIN)
    public ResponseEntity<CompanySetupResponse> getCompany() {
        return ResponseEntity.ok(companyService.getCompany());
    }

    @PutMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<CompanySetupResponse> updateCompany(@Valid @RequestBody AdminCompanyRequest request) {
        return ResponseEntity.ok(companyService.updateCompany(request));
    }
}

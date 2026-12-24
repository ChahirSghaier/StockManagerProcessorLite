package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.setup.CompanySetupResponse;
import ch.sghaier.mystocky.dto.setup.SetupAdminRequest;
import ch.sghaier.mystocky.dto.setup.SetupBusinessRequest;
import ch.sghaier.mystocky.dto.setup.SetupCompanyRequest;
import ch.sghaier.mystocky.dto.setup.SetupLocationRequest;
import ch.sghaier.mystocky.dto.setup.SetupOperationsRequest;
import ch.sghaier.mystocky.dto.setup.SetupPrinterRequest;
import ch.sghaier.mystocky.dto.setup.SetupStatusResponse;
import ch.sghaier.mystocky.entities.config.SetupStep;
import ch.sghaier.mystocky.services.SetupBootstrapService;
import ch.sghaier.mystocky.services.SetupStateService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/setup")
@RequiredArgsConstructor
public class SetupController {

    private final SetupBootstrapService setupBootstrapService;
    private final SetupStateService setupStateService;

    @GetMapping("/status")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<SetupStatusResponse> status() {
        boolean hasAdmin = setupBootstrapService.isAdminCreated();
        SetupStatusResponse.SetupStatusResponseBuilder builder = SetupStatusResponse.builder()
                .state(setupStateService.getBootstrapState())
                .completed(setupStateService.isSetupCompleted())
                .adminExists(hasAdmin)
                .step(setupStateService.getCurrentStep().name());

        CompanySetupResponse company = setupBootstrapService.getCompany();
        if (company != null && company.getCompanyName() != null) {
            builder.country(company.getCountry())
                    .fiscalCountry(company.getFiscalCountry())
                    .currency(company.getCurrency())
                    .currencyDecimals(company.getCurrencyDecimals())
                    .defaultTaxRate(company.getVatRate())
                    .fiscalLocalization(company.getFiscalCountry())
                    .configurationSource(company.getConfigurationSource());
        }

        return ResponseEntity.ok(builder.build());
    }

    @GetMapping("/company")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<CompanySetupResponse> getCompany() {
        return ResponseEntity.ok(setupBootstrapService.getCompany());
    }

    @PostMapping("/company")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<SetupStatusResponse> company(@Valid @RequestBody SetupCompanyRequest request) {
        return ResponseEntity.ok(setupBootstrapService.executeCompanyStep(request));
    }

    @PostMapping("/admin")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<SetupStatusResponse> admin(@Valid @RequestBody SetupAdminRequest request) {
        return ResponseEntity.ok(setupBootstrapService.executeAdminStep(request));
    }

    @PostMapping("/location")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<SetupStatusResponse> location(@Valid @RequestBody SetupLocationRequest request) {
        return ResponseEntity.ok(setupBootstrapService.executeLocationStep(request));
    }

    @PostMapping("/business")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<SetupStatusResponse> business(@Valid @RequestBody SetupBusinessRequest request) {
        return ResponseEntity.ok(setupBootstrapService.executeBusinessStep(request));
    }

    @PostMapping("/finalize")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<SetupStatusResponse> finalizeSetup() {
        autoAdvanceToPrinter();
        return ResponseEntity.ok(setupBootstrapService.finalizeSetup());
    }

    private void autoAdvanceToPrinter() {
        SetupStep current = setupStateService.getCurrentStep();
        String currency = setupBootstrapService.getCompanyCurrencyOrDefault(null);
        if (current.ordinal() < SetupStep.LOCATION.ordinal()) {
            setupBootstrapService.ensureDefaultLocations();
            setupBootstrapService.executeLocationStep(
                    SetupLocationRequest.builder().locationType("MAGASIN").build());
            setupBootstrapService.executeBusinessStep(new SetupBusinessRequest(currency, null, null));
            setupBootstrapService.executeOperationsStep(new SetupOperationsRequest());
            setupBootstrapService.executePrinterStep(new SetupPrinterRequest());
        } else if (current.ordinal() < SetupStep.BUSINESS.ordinal()) {
            setupBootstrapService.executeBusinessStep(new SetupBusinessRequest(currency, null, null));
            setupBootstrapService.executeOperationsStep(new SetupOperationsRequest());
            setupBootstrapService.executePrinterStep(new SetupPrinterRequest());
        } else if (current.ordinal() < SetupStep.OPERATIONS.ordinal()) {
            setupBootstrapService.executeOperationsStep(new SetupOperationsRequest());
            setupBootstrapService.executePrinterStep(new SetupPrinterRequest());
        } else if (current.ordinal() < SetupStep.PRINTER.ordinal()) {
            setupBootstrapService.executePrinterStep(new SetupPrinterRequest());
        }
    }
}

package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.setup.BootstrapState;
import ch.sghaier.mystocky.entities.config.SetupStep;
import ch.sghaier.mystocky.domain.entity.SetupStateJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaSetupStateRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
@RequiredArgsConstructor
@Transactional
@Slf4j
public class SetupStateService {

    private final AtomicBoolean initialized = new AtomicBoolean(false);

    private final JpaSetupStateRepository setupStateRepository;

    @Transactional(readOnly = true)
    public boolean isSetupCompleted() {
        return setupStateRepository.findAll()
                .stream()
                .findFirst()
                .map(s -> SetupStep.DONE.name().equals(s.getStep()) || SetupStep.LICENSE.name().equals(s.getStep()))
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public SetupStateJpa getState() {
        return setupStateRepository.findAll()
                .stream()
                .findFirst()
                .orElse(null);
    }

    @Transactional(readOnly = true)
    public SetupStep getCurrentStep() {
        SetupStateJpa state = getState();
        if (state == null) return SetupStep.PENDING;
        SetupStep storedStep = SetupStep.valueOf(state.getStep());
        return storedStep == SetupStep.LICENSE ? SetupStep.DONE : storedStep;
    }

    public void advanceStep() {
        SetupStateJpa state = getOrCreate();
        String nextStep = SetupStep.valueOf(state.getStep()).next().name();
        state.setStep(nextStep);
        state.setUpdatedAt(LocalDateTime.now());
        setupStateRepository.save(state);
        log.info("SetupState advanced to: {}", state.getStep());
    }

    public void markCompleted() {
        SetupStateJpa state = getOrCreate();
        state.setStep(SetupStep.DONE.name());
        state.setUpdatedAt(LocalDateTime.now());
        state.setCompletedAt(LocalDateTime.now());
        setupStateRepository.save(state);
        log.info("SetupState marked as COMPLETED");
    }

    public void setCompanyId(String companyId) {
        SetupStateJpa state = getOrCreate();
        state.setCompanyId(companyId);
        state.setUpdatedAt(LocalDateTime.now());
        setupStateRepository.save(state);
    }

    public void setAdminUserId(String adminUserId) {
        SetupStateJpa state = getOrCreate();
        state.setAdminUserId(adminUserId);
        state.setUpdatedAt(LocalDateTime.now());
        setupStateRepository.save(state);
    }

    public void setLocationId(String locationId) {
        SetupStateJpa state = getOrCreate();
        state.setLocationId(locationId);
        state.setUpdatedAt(LocalDateTime.now());
        setupStateRepository.save(state);
    }

    public void initializeIfMissing() {
        if (getState() == null) {
            SetupStateJpa state = new SetupStateJpa();
            state.setId(UUID.randomUUID().toString());
            state.setStep(SetupStep.PENDING.name());
            state.setCreatedAt(LocalDateTime.now());
            state.setUpdatedAt(LocalDateTime.now());
            setupStateRepository.save(state);
            log.info("SetupState initialized to PENDING");
        }
    }

    public void markInitialized() {
        if (initialized.compareAndSet(false, true)) {
            log.info("SetupStateService marked as initialized");
        }
    }

    public boolean isInitialized() {
        return initialized.get();
    }

    public BootstrapState getBootstrapState() {
        return initialized.get() ? BootstrapState.READY : BootstrapState.INITIALIZING;
    }

    public void resetAdminPassword(String newPassword) {
        // no-op placeholder — actual reset done in ApplicationInitializer
    }

    private SetupStateJpa getOrCreate() {
        SetupStateJpa existing = getState();
        if (existing != null) {
            return existing;
        }
        SetupStateJpa state = new SetupStateJpa();
        state.setId(UUID.randomUUID().toString());
        state.setStep(SetupStep.PENDING.name());
        state.setCreatedAt(LocalDateTime.now());
        state.setUpdatedAt(LocalDateTime.now());
        return setupStateRepository.save(state);
    }
}

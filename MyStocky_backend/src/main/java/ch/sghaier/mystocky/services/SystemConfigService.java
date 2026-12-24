package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.entities.config.SystemConfigKey;
import ch.sghaier.mystocky.domain.entity.SystemConfigJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaSystemConfigRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
@Slf4j
public class SystemConfigService {

    private final JpaSystemConfigRepository configRepository;

    public void saveConfig(SystemConfigKey key, String value) {
        String dbKey = key.getDbKey();
        Optional<SystemConfigJpa> existing = configRepository.findByConfigKey(dbKey);
        SystemConfigJpa config = existing.orElseGet(() -> {
            SystemConfigJpa c = new SystemConfigJpa();
            c.setId(UUID.randomUUID().toString());
            c.setConfigKey(dbKey);
            c.setCreatedAt(LocalDateTime.now());
            return c;
        });
        config.setConfigValue(value != null ? value : "");
        config.setValueType(key.getValueType());
        config.setUpdatedAt(LocalDateTime.now());
        configRepository.save(config);
        log.debug("System config saved: {} ({}) = {}", key, key.getValueType(), value);
    }

    @Transactional(readOnly = true)
    public String getConfig(SystemConfigKey key, String defaultValue) {
        return configRepository.findByConfigKey(key.getDbKey())
                .map(SystemConfigJpa::getConfigValue)
                .orElse(defaultValue);
    }

    @Transactional(readOnly = true)
    public String getConfig(SystemConfigKey key) {
        return getConfig(key, null);
    }

    @Transactional(readOnly = true)
    public boolean getBoolean(SystemConfigKey key) {
        return getBoolean(key, false);
    }

    @Transactional(readOnly = true)
    public boolean getBoolean(SystemConfigKey key, boolean defaultValue) {
        String val = getConfig(key, null);
        if (val == null) return defaultValue;
        return "true".equalsIgnoreCase(val) || "1".equals(val);
    }

    @Transactional(readOnly = true)
    public int getInt(SystemConfigKey key, int defaultValue) {
        String val = getConfig(key, null);
        if (val == null) return defaultValue;
        try { return Integer.parseInt(val); }
        catch (NumberFormatException e) { return defaultValue; }
    }

    @Transactional(readOnly = true)
    public double getDouble(SystemConfigKey key, double defaultValue) {
        String val = getConfig(key, null);
        if (val == null) return defaultValue;
        try { return Double.parseDouble(val); }
        catch (NumberFormatException e) { return defaultValue; }
    }

    public void deleteConfig(SystemConfigKey key) {
        configRepository.findByConfigKey(key.getDbKey()).ifPresent(configRepository::delete);
    }
}

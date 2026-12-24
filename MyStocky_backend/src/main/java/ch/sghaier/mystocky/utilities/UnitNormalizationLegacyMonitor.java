package ch.sghaier.mystocky.utilities;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.ConcurrentHashMap;
import java.util.Map;

public final class UnitNormalizationLegacyMonitor {

    private static final Logger log = LoggerFactory.getLogger(UnitNormalizationLegacyMonitor.class);
    private static final Map<String, AtomicLong> callCount = new ConcurrentHashMap<>();

    private UnitNormalizationLegacyMonitor() {
    }

    public static void record(String sourceClass, Object input) {
        String key = sourceClass;
        callCount.computeIfAbsent(key, k -> new AtomicLong()).incrementAndGet();
        log.warn("[DEPRECATED UNIT NORMALIZER] source={} input='{}' (total={})",
                sourceClass, input, callCount.get(key).get());
    }

    public static long getCallCount(String sourceClass) {
        return callCount.getOrDefault(sourceClass, new AtomicLong()).get();
    }

    public static Map<String, Long> snapshot() {
        Map<String, Long> result = new ConcurrentHashMap<>();
        callCount.forEach((k, v) -> result.put(k, v.get()));
        return result;
    }

    public static void reset() {
        callCount.clear();
    }
}

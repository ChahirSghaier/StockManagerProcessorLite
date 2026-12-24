package ch.sghaier.mystocky.entities.config;

public enum SystemConfigKey {

    CURRENCY("STRING"),
    DEFAULT_TAX_RATE("NUMBER"),
    INVOICE_NUMBERING_SEED("STRING"),
    INVOICE_REMINDER_DELAY_DAYS("NUMBER"),
    PAYMENT_GRACE_PERIOD_DAYS("NUMBER"),
    STOCK_ALERT_THRESHOLD("NUMBER"),
    OFFLINE_FIRST("BOOLEAN"),
    MULTI_LOCATION("BOOLEAN"),
    DEFAULT_PRINTER("STRING"),
    RECEIPT_FORMAT("STRING"),
    PAPER_SIZE("STRING"),
    SYSTEM_INITIALIZED("BOOLEAN"),
    SYSTEM_IMMUTABLE_BOUND("BOOLEAN");

    private final String valueType;

    SystemConfigKey(String valueType) {
        this.valueType = valueType;
    }

    public String getValueType() {
        return valueType;
    }

    public String getDbKey() {
        return name().toLowerCase();
    }

    public static SystemConfigKey fromDbKey(String dbKey) {
        for (SystemConfigKey k : values()) {
            if (k.getDbKey().equals(dbKey)) return k;
        }
        throw new IllegalArgumentException("Unknown config key: " + dbKey);
    }
}

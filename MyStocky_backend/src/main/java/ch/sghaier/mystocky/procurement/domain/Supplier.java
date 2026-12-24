package ch.sghaier.mystocky.procurement.domain;

import java.time.Instant;

public class Supplier {
    private final SupplierId id;
    private String name;
    private String code;
    private String matriculeFiscal;
    private String contactEmail;
    private String phone;
    private boolean active;

    public Supplier(SupplierId id, String name, String code) {
        this.id = id;
        this.name = name;
        this.code = code;
        this.active = true;
    }

    public SupplierId id() { return id; }
    public String name() { return name; }
    public String code() { return code; }
    public String matriculeFiscal() { return matriculeFiscal; }
    public String contactEmail() { return contactEmail; }
    public String phone() { return phone; }
    public boolean active() { return active; }

    public void setMatriculeFiscal(String matriculeFiscal) { this.matriculeFiscal = matriculeFiscal; }

    public void updateContact(String email, String phone) {
        this.contactEmail = email;
        this.phone = phone;
    }

    public void deactivate() { this.active = false; }
    public void activate() { this.active = true; }
}

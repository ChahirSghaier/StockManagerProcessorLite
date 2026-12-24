package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "invoice_tax_summary", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"invoice_id", "tax_code"})
}, indexes = {
    @Index(name = "idx_invoice_tax_summary_invoice_id", columnList = "invoice_id")
})
public class InvoiceTaxSummaryJpa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invoice_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_tax_summary_invoice"))
    @org.hibernate.annotations.OnDelete(action = org.hibernate.annotations.OnDeleteAction.CASCADE)
    private InvoiceJpa invoice;

    @Column(name = "tax_code", nullable = false, length = 32)
    private String taxCode;

    @Column(name = "tax_name", nullable = false, length = 128)
    private String taxName;

    @Column(name = "tax_rate", nullable = false, columnDefinition = "TEXT")
    private String taxRate;

    @Column(name = "taxable_base", nullable = false, columnDefinition = "TEXT")
    private String taxableBase;

    @Column(name = "tax_amount", nullable = false, columnDefinition = "TEXT")
    private String taxAmount;

    @Column(name = "line_count", nullable = false)
    private Integer lineCount;

    public InvoiceTaxSummaryJpa() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public InvoiceJpa getInvoice() { return invoice; }
    public void setInvoice(InvoiceJpa invoice) { this.invoice = invoice; }

    public String getTaxCode() { return taxCode; }
    public void setTaxCode(String taxCode) { this.taxCode = taxCode; }

    public String getTaxName() { return taxName; }
    public void setTaxName(String taxName) { this.taxName = taxName; }

    public String getTaxRate() { return taxRate; }
    public void setTaxRate(String taxRate) { this.taxRate = taxRate; }

    public String getTaxableBase() { return taxableBase; }
    public void setTaxableBase(String taxableBase) { this.taxableBase = taxableBase; }

    public String getTaxAmount() { return taxAmount; }
    public void setTaxAmount(String taxAmount) { this.taxAmount = taxAmount; }

    public Integer getLineCount() { return lineCount; }
    public void setLineCount(Integer lineCount) { this.lineCount = lineCount; }
}

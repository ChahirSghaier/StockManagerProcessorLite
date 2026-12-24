package ch.sghaier.mystocky.persistence;

import ch.sghaier.mystocky.config.JpaConfig;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.procurement.api.StockWritePort;
import ch.sghaier.mystocky.procurement.application.ReceivePurchaseOrderLineCommand;
import ch.sghaier.mystocky.procurement.application.ReceivePurchaseOrderLineUseCase;
import ch.sghaier.mystocky.procurement.application.StockReceiptFailedException;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLine;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderStatus;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.internal.JpaPurchaseOrderRepositoryAdapter;
import ch.sghaier.mystocky.procurement.internal.JpaReceivingLocationAdapter;
import ch.sghaier.mystocky.procurement.internal.PurchaseOrderRepository;
import ch.sghaier.mystocky.returns.api.ReturnStockPort;
import ch.sghaier.mystocky.returns.domain.ReturnDirection;
import ch.sghaier.mystocky.returns.domain.ReturnOrder;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.domain.ReturnOrderStatus;
import ch.sghaier.mystocky.returns.internal.ReturnFilter;
import ch.sghaier.mystocky.returns.internal.ReturnService;
import ch.sghaier.mystocky.returns.internal.jpa.JpaReturnRepositoryAdapter;
import ch.sghaier.mystocky.sales.domain.SalesOrder;
import ch.sghaier.mystocky.sales.domain.SalesOrderId;
import ch.sghaier.mystocky.sales.domain.SalesOrderLine;
import ch.sghaier.mystocky.sales.internal.jpa.JpaSalesOrderRepositoryAdapter;
import ch.sghaier.mystocky.shared.persistence.InstantTextCodec;
import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import ch.sghaier.mystocky.transfer.domain.TransferOrderLine;
import ch.sghaier.mystocky.transfer.internal.TransferFilter;
import ch.sghaier.mystocky.transfer.internal.jpa.JpaTransferOrderRepositoryAdapter;
import java.math.BigDecimal;
import java.sql.Connection;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import ch.sghaier.mystocky.services.database.DatabaseVersionService;
import ch.sghaier.mystocky.services.database.MigrationRunResult;
import ch.sghaier.mystocky.services.database.MigrationRunner;
import ch.sghaier.mystocky.services.database.V1_LegacyStockBalancesPreflightMigration;
import ch.sghaier.mystocky.services.database.V2_CreateCurrentSchemaMigration;
import ch.sghaier.mystocky.services.database.V3_LegacySchemaCleanupMigration;
import ch.sghaier.mystocky.services.database.V4_RemoveWarehouseTableMigration;
import ch.sghaier.mystocky.services.database.V5_LocationColumnRenameMigration;
import ch.sghaier.mystocky.services.database.V6_PerformanceIndexesMigration;
import ch.sghaier.mystocky.services.database.V7_NormalizeUnitValuesMigration;
import ch.sghaier.mystocky.services.database.V8_LocationDescriptionColumnMigration;
import ch.sghaier.mystocky.services.database.V9_PurchaseCurrencyMigration;
import ch.sghaier.mystocky.services.database.V10_SalesLineFinancialSnapshotMigration;
import ch.sghaier.mystocky.services.database.V11_SourcePurchaseTraceabilityMigration;
import ch.sghaier.mystocky.services.database.V12_LocationCompositionContractMigration;
import ch.sghaier.mystocky.services.database.V13_RenameCommercialUnitToBaseUnitMigration;
import ch.sghaier.mystocky.services.database.V14_AddInvoiceLineCostColumnsMigration;
import ch.sghaier.mystocky.services.database.V15_LocationStorageAreaMigration;
import ch.sghaier.mystocky.services.database.V16_CompanyFiscalCountryMigration;
import ch.sghaier.mystocky.services.database.V17_InvoiceMultiTaxPersistenceMigration;
import ch.sghaier.mystocky.services.database.V18_ProductTaxCodeMigration;
import ch.sghaier.mystocky.services.database.V19_SupplierExtendedFieldsMigration;
import ch.sghaier.mystocky.services.database.V20_SupplierInvoiceIdentityMigration;
import ch.sghaier.mystocky.services.database.V21_InvoiceGlobalDiscountMigration;
import ch.sghaier.mystocky.services.database.V22_InvoiceStockExitStateMigration;
import ch.sghaier.mystocky.services.database.V23_OrderRepositoryTablesMigration;
import ch.sghaier.mystocky.services.database.V24_PaymentLedgerOperationTypeMigration;
import ch.sghaier.mystocky.services.database.V25_AgentDailySessionRefundColumnsMigration;
import ch.sghaier.mystocky.services.database.V26_ImmediateStockTransferOperationsMigration;
import ch.sghaier.mystocky.services.database.V27_InvoiceReturnStableIdentityMigration;
import ch.sghaier.mystocky.services.database.V28_StockInitializationOperationsMigration;
import ch.sghaier.mystocky.services.database.V29_MoneyV2ProductPricingColumnsMigration;
import ch.sghaier.mystocky.services.database.V30_MoneyV2ProductPricingConstraintsMigration;
import ch.sghaier.mystocky.services.database.V31_InvoiceExactFinancialSnapshotsMigration;
import ch.sghaier.mystocky.services.database.V32_PaymentAndReturnExactSnapshotsMigration;
import ch.sghaier.mystocky.services.database.V33_PurchaseReturnStockTraceabilityMigration;
import ch.sghaier.mystocky.services.database.V34_InvoiceFinancialCorrectionsMigration;
import ch.sghaier.mystocky.services.database.V35_InvoiceAndPhysicalReturnSeparationMigration;
import ch.sghaier.mystocky.services.database.V36_ProcurementTablesMigration;
import ch.sghaier.mystocky.services.database.V37_ProductUnitPricingMoneyV2Migration;
import ch.sghaier.mystocky.services.database.V38_CategoryIconMigration;
import ch.sghaier.mystocky.services.database.V39_ExactInvoiceCostSnapshotsMigration;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.boot.test.mock.mockito.MockBean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.TestInstance.Lifecycle.PER_CLASS;

@SpringBootTest(classes = JpaOrderRepositoryAdaptersIntegrationTest.TestConfig.class)
@ActiveProfiles("jpa")
@TestInstance(PER_CLASS)
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:sqlite:file:order_adapter_repo_test?mode=memory&cache=shared",
    "spring.datasource.driver-class-name=org.sqlite.JDBC",
    "spring.datasource.password=",
    "spring.datasource.hikari.maximum-pool-size=1",
    "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
    "spring.jpa.hibernate.ddl-auto=none",
    "spring.sql.init.mode=never"
})
class JpaOrderRepositoryAdaptersIntegrationTest {

    @SpringBootConfiguration
    @EnableAutoConfiguration
    @Import({
        JpaConfig.class,
        InstantTextCodec.class,
        JpaReturnRepositoryAdapter.class,
        JpaSalesOrderRepositoryAdapter.class,
        JpaTransferOrderRepositoryAdapter.class,
        JpaPurchaseOrderRepositoryAdapter.class,
        JpaReceivingLocationAdapter.class,
        ReturnService.class,
        ch.sghaier.mystocky.returns.internal.InvoiceReturnStockLinkService.class,
        ReceivePurchaseOrderLineUseCase.class
    })
    static class TestConfig {}

    @Autowired private JpaReturnRepositoryAdapter returns;
    @Autowired private JpaSalesOrderRepositoryAdapter sales;
    @Autowired private JpaTransferOrderRepositoryAdapter transfers;
    @Autowired private ReturnService returnService;
    @Autowired private ReceivePurchaseOrderLineUseCase receivePurchaseOrderLine;
    @Autowired private PurchaseOrderRepository purchaseOrders;
    @Autowired private JpaStockLocationRepository stockLocations;
    @Autowired private JdbcTemplate jdbcTemplate;

    @MockBean private ReturnStockPort returnStockPort;
    @MockBean private StockWritePort stockWritePort;
    @org.springframework.boot.test.mock.mockito.MockBean
    private ch.sghaier.mystocky.returns.internal.InvoiceReturnStockLinkService invoiceReturnStockLinkService;

    @BeforeAll
    void migrateV22SchemaBeforeJPAAdapterTests() throws Exception {
        var dataSource = jdbcTemplate.getDataSource();
        new MigrationRunner(dataSource, new DatabaseVersionService(), List.of(
            new V1_LegacyStockBalancesPreflightMigration(),
            new V2_CreateCurrentSchemaMigration(),
            new V3_LegacySchemaCleanupMigration(),
            new V4_RemoveWarehouseTableMigration(),
            new V5_LocationColumnRenameMigration(),
            new V6_PerformanceIndexesMigration(),
            new V7_NormalizeUnitValuesMigration(),
            new V8_LocationDescriptionColumnMigration(),
            new V9_PurchaseCurrencyMigration(),
            new V10_SalesLineFinancialSnapshotMigration(),
            new V11_SourcePurchaseTraceabilityMigration(),
            new V12_LocationCompositionContractMigration(),
            new V13_RenameCommercialUnitToBaseUnitMigration(),
            new V14_AddInvoiceLineCostColumnsMigration(),
            new V15_LocationStorageAreaMigration(),
            new V16_CompanyFiscalCountryMigration(),
            new V17_InvoiceMultiTaxPersistenceMigration(),
            new V18_ProductTaxCodeMigration(),
            new V19_SupplierExtendedFieldsMigration(),
            new V20_SupplierInvoiceIdentityMigration(),
            new V21_InvoiceGlobalDiscountMigration(),
            new V22_InvoiceStockExitStateMigration(),
            new V23_OrderRepositoryTablesMigration(),
            new V24_PaymentLedgerOperationTypeMigration(),
            new V25_AgentDailySessionRefundColumnsMigration(),
            new V26_ImmediateStockTransferOperationsMigration(),
            new V27_InvoiceReturnStableIdentityMigration(),
            new V28_StockInitializationOperationsMigration(),
            new V29_MoneyV2ProductPricingColumnsMigration(),
            new V30_MoneyV2ProductPricingConstraintsMigration(),
            new V31_InvoiceExactFinancialSnapshotsMigration(),
            new V32_PaymentAndReturnExactSnapshotsMigration(),
            new V33_PurchaseReturnStockTraceabilityMigration(),
            new V34_InvoiceFinancialCorrectionsMigration(),
            new V35_InvoiceAndPhysicalReturnSeparationMigration(),
            new V36_ProcurementTablesMigration(),
            new V37_ProductUnitPricingMoneyV2Migration(),
            new V38_CategoryIconMigration(),
            new V39_ExactInvoiceCostSnapshotsMigration()
        )).migrateIfNeeded();

        try (Connection connection = jdbcTemplate.getDataSource().getConnection()) {
            try (var statement = connection.createStatement()) {
                statement.executeUpdate("drop table return_order_lines");
                statement.executeUpdate("drop table return_orders");
                statement.executeUpdate("drop table sales_order_lines");
                statement.executeUpdate("drop table sales_orders");
                statement.executeUpdate("drop table transfer_order_lines");
                statement.executeUpdate("drop table transfer_orders");
                statement.executeUpdate("insert into purchase_orders(id, supplier_id, location_code, currency, "
                    + "status, created_at, created_by) values ('00000000-0000-0000-0000-000000000022', "
                    + "'00000000-0000-0000-0000-000000000023', 'STORE-LEGACY', 'TND', 'APPROVED', "
                    + "'2026-09-30 12:00:00', 'legacy-agent')");
                statement.executeUpdate("insert into purchase_order_lines(id, purchase_order_id, product_id, unit, "
                    + "ordered_quantity, received_quantity, status, unit_price_ht) values "
                    + "('00000000-0000-0000-0000-000000000024', '00000000-0000-0000-0000-000000000022', "
                    + "'LEGACY-PRODUCT', 'CARTON', 10, 3, 'PARTIAL', 25.0000)");
            }
            new DatabaseVersionService().markApplied(connection, 22);
        }

        MigrationRunResult result = new MigrationRunner(
            dataSource,
            new DatabaseVersionService(),
            List.of(new V23_OrderRepositoryTablesMigration(), new V24_PaymentLedgerOperationTypeMigration(),
                    new V25_AgentDailySessionRefundColumnsMigration(),
                    new V26_ImmediateStockTransferOperationsMigration(),
                    new V27_InvoiceReturnStableIdentityMigration(),
                    new V28_StockInitializationOperationsMigration(),
                    new V29_MoneyV2ProductPricingColumnsMigration(),
                    new V30_MoneyV2ProductPricingConstraintsMigration(),
                    new V31_InvoiceExactFinancialSnapshotsMigration(),
                    new V32_PaymentAndReturnExactSnapshotsMigration(),
                    new V33_PurchaseReturnStockTraceabilityMigration(),
                    new V34_InvoiceFinancialCorrectionsMigration(),
                    new V35_InvoiceAndPhysicalReturnSeparationMigration(),
                    new V36_ProcurementTablesMigration(),
                    new V37_ProductUnitPricingMoneyV2Migration(),
                    new V38_CategoryIconMigration(),
                    new V39_ExactInvoiceCostSnapshotsMigration())
        ).migrateIfNeeded();
        assertEquals(22, result.initialVersion());
        assertEquals(39, result.finalVersion());
        assertEquals(List.of(23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39), result.appliedVersions());
    }

    @Test
    void returnOrderRoundTripsAndUsesDatabaseFilteringAndPagination() {
        ReturnOrder first = new ReturnOrder(
            ReturnOrderId.generate(), ReturnDirection.CUSTOMER_RETURN, "STORE-A",
            List.of(
                new ReturnOrderLine("P-1", "PIECE", 2, "MOV-1", "damaged"),
                new ReturnOrderLine("P-2", "BOX", 1, "MOV-2", "surplus", "source-return-2")
            ), "agent-a"
        );
        returns.save(first);
        first.confirm();
        returns.save(first);

        ReturnOrder restored = returns.findById(first.id());
        assertNotNull(restored);
        assertEquals(first.id(), restored.id());
        assertEquals(first.status(), restored.status());
        assertEquals(first.createdAt(), restored.createdAt());
        assertEquals(first.lines(), restored.lines());

        ReturnOrder second = new ReturnOrder(
            ReturnOrderId.generate(), ReturnDirection.VENDOR_RETURN, "STORE-B",
            List.of(new ReturnOrderLine("P-2", "BOX", 1, null, "surplus")), "admin"
        );
        returns.save(second);

        Page<ReturnOrder> page = returns.findAll(
            PageRequest.of(0, 1, Sort.by(Sort.Direction.DESC, "createdAt")),
            new ReturnFilter("agent-a", "CONFIRMED", "CUSTOMER_RETURN", "store-a", null, null)
        );
        assertEquals(1, page.getTotalElements());
        assertEquals(1, page.getContent().size());
        assertEquals(first.id(), page.getContent().get(0).id());
    }

    @Test
    void salesAndTransferOrdersRoundTripAggregateStateAndLines() {
        SalesOrder sale = new SalesOrder(
            SalesOrderId.generate(), List.of(
                new SalesOrderLine("P-3", "PIECE", 3, "RES-3", false),
                new SalesOrderLine("P-5", "BOX", 1, "RES-5", true)
            ), "agent"
        );
        sales.save(sale);
        sale.confirm();
        sales.save(sale);
        SalesOrder restoredSale = sales.findById(sale.id());
        assertEquals(sale.status(), restoredSale.status());
        assertEquals(sale.createdAt(), restoredSale.createdAt());
        assertEquals(sale.lines(), restoredSale.lines());

        TransferOrder transfer = new TransferOrder(
            TransferOrderId.generate(), "STORE-A", "STORE-B",
            List.of(new TransferOrderLine("P-4", "CARTON", 1.5)), "admin"
        );
        transfers.save(transfer);
        transfer.execute();
        transfers.save(transfer);
        TransferOrder restoredTransfer = transfers.findById(transfer.id());
        assertEquals(transfer.status(), restoredTransfer.status());
        assertEquals(transfer.createdAt(), restoredTransfer.createdAt());
        assertEquals(transfer.executedAt(), restoredTransfer.executedAt());
        assertEquals(transfer.lines(), restoredTransfer.lines());

        Page<TransferOrder> filtered = transfers.findAll(
            PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "createdAt")),
            new TransferFilter(null, "COMPLETED", "store-a", "STORE-B", null, null)
        );
        assertEquals(1, filtered.getTotalElements());
        assertEquals(transfer.id(), filtered.getContent().get(0).id());
    }

    @Test
    void v22PurchaseOrderRemainsReadableThroughJpaAdapterAfterV23Upgrade() {
        PurchaseOrder legacy = purchaseOrders.findById(
            PurchaseOrderId.fromString("00000000-0000-0000-0000-000000000022"));

        assertNotNull(legacy);
        assertEquals(PurchaseOrderStatus.APPROVED, legacy.status());
        assertEquals("STORE-LEGACY", legacy.locationCode());
        assertEquals("LEGACY-PRODUCT", legacy.lines().get(0).productId());
        assertEquals(10.0, legacy.lines().get(0).orderedQuantity());
        assertEquals(3.0, legacy.lines().get(0).receivedQuantity());
        assertEquals(0, new BigDecimal("25.0000").compareTo(legacy.lines().get(0).unitPriceHT()));
    }

    @Test
    void returnCompletionRollsBackEarlierStockWritesWhenLaterLineFails() {
        createProbeTable();
        ReturnOrderId id = returnService.create(
            ReturnDirection.CUSTOMER_RETURN,
            "STORE-ROLLBACK",
            List.of(
                new ReturnOrderLine("P-RETURN-1", "PIECE", 1, "ORIGINAL-MOVEMENT-1", "damaged"),
                new ReturnOrderLine("P-RETURN-2", "PIECE", 1, "ORIGINAL-MOVEMENT-2", "damaged")
            ),
            "agent"
        );
        returnService.confirm(id);

        AtomicInteger movementAttempts = new AtomicInteger();
        when(returnStockPort.writeIn(any(), any(), any(), any(Double.class), any(), any()))
            .thenAnswer(invocation -> {
                int attempt = movementAttempts.incrementAndGet();
                jdbcTemplate.update("insert into transaction_probe(id) values (?)", "return-" + attempt);
                return attempt == 1
                    ? ReturnStockPort.MovementResult.success("movement-1")
                    : ReturnStockPort.MovementResult.failure("simulated second movement failure");
            });

        ReturnService.CompleteResult result = returnService.complete(id);

        assertFalse(result.success());
        assertEquals(2, movementAttempts.get());
        assertEquals(0, jdbcTemplate.queryForObject("select count(*) from transaction_probe", Integer.class));
        assertEquals(ReturnOrderStatus.CONFIRMED, returnService.getReturn(id).status());
    }

    @Test
    void receivingRollsBackStockWhenPurchaseOrderPersistenceFails() {
        createProbeTable();
        String locationCode = "LOC-RECEIVE-ROLLBACK";
        StockLocationJpa location = new StockLocationJpa();
        location.setId(UUID.randomUUID().toString());
        location.setCode(locationCode);
        location.setLabel("Receiving rollback location");
        location.setType(LocationType.STORE);
        location.setKind(LocationKind.STORAGE_AREA);
        location.setActive(true);
        stockLocations.saveAndFlush(location);

        PurchaseOrder order = new PurchaseOrder(
            PurchaseOrderId.generate(),
            SupplierId.generate(),
            locationCode,
            "TND",
            List.of(new PurchaseOrderLine("P-RECEIVE-1", "PIECE", 5, new BigDecimal("2.500"))),
            "admin"
        );
        order.submit();
        order.approve();
        purchaseOrders.save(order);

        jdbcTemplate.execute("create trigger fail_receiving_line_insert before insert on purchase_order_lines "
            + "when new.purchase_order_id = '" + order.id() + "' begin "
            + "select raise(abort, 'simulated purchase-order persistence failure'); end");
        when(stockWritePort.recordReceipt(any(), any(), any(), any(Double.class), any(), any()))
            .thenAnswer(invocation -> {
                jdbcTemplate.update("insert into transaction_probe(id) values (?)", "receiving-stock-write");
                return StockWritePort.ReceiptResult.success("movement-receipt");
            });

        assertThrows(Exception.class, () -> receivePurchaseOrderLine.execute(
                new ReceivePurchaseOrderLineCommand(order.id(), 0, 2)));

        assertEquals(0, jdbcTemplate.queryForObject("select count(*) from transaction_probe", Integer.class));
        PurchaseOrder restored = purchaseOrders.findById(order.id());
        assertEquals(PurchaseOrderStatus.APPROVED, restored.status());
        assertEquals(0.0, restored.lines().get(0).receivedQuantity());
        jdbcTemplate.execute("drop trigger fail_receiving_line_insert");
    }

    @Test
    void receivingRollsBackStockWriteWhenStockPortReportsFailure() {
        createProbeTable();
        String locationCode = "LOC-RECEIVE-STOCK-FAILURE";
        StockLocationJpa location = new StockLocationJpa();
        location.setId(UUID.randomUUID().toString());
        location.setCode(locationCode);
        location.setLabel("Receiving stock failure location");
        location.setType(LocationType.STORE);
        location.setKind(LocationKind.STORAGE_AREA);
        location.setActive(true);
        stockLocations.saveAndFlush(location);

        PurchaseOrder order = new PurchaseOrder(
                PurchaseOrderId.generate(), SupplierId.generate(), locationCode, "TND",
                List.of(new PurchaseOrderLine("P-RECEIVE-FAIL", "PIECE", 5, new BigDecimal("2.500"))), "admin");
        order.submit();
        order.approve();
        purchaseOrders.save(order);
        when(stockWritePort.recordReceipt(any(), any(), any(), any(Double.class), any(), any()))
                .thenAnswer(invocation -> {
                    jdbcTemplate.update("insert into transaction_probe(id) values (?)", "receiving-stock-failure");
                    return StockWritePort.ReceiptResult.failure("simulated stock failure");
                });

        assertThrows(StockReceiptFailedException.class, () -> receivePurchaseOrderLine.execute(
                new ReceivePurchaseOrderLineCommand(order.id(), 0, 2)));

        assertEquals(0, jdbcTemplate.queryForObject("select count(*) from transaction_probe", Integer.class));
        PurchaseOrder restored = purchaseOrders.findById(order.id());
        assertEquals(PurchaseOrderStatus.APPROVED, restored.status());
        assertEquals(0.0, restored.lines().get(0).receivedQuantity());
    }

    private void createProbeTable() {
        jdbcTemplate.execute("create table if not exists transaction_probe (id varchar(100) primary key)");
        jdbcTemplate.update("delete from transaction_probe");
    }
}

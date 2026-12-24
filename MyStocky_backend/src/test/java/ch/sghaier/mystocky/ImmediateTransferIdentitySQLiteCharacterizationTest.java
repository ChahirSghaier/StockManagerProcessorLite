package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.dto.stock.TransferItemRequest;
import ch.sghaier.mystocky.dto.stock.TransferRequest;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.transfer.application.immediate.ImmediateTransferCommand;
import ch.sghaier.mystocky.transfer.application.immediate.ImmediateTransferUseCase;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.sql.DataSource;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles({"prod", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
        "spring.sql.init.mode=never",
        "JWT_SECRET=s19-immediate-transfer-characterization"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ImmediateTransferIdentitySQLiteCharacterizationTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-immediate-transfer-" + UUID.randomUUID() + ".db").toAbsolutePath();
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + databasePath);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "4");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private DataSource dataSource;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private LocationFactory locationFactory;
    @Autowired private JpaProductRepository products;
    @Autowired private JpaStockLocationRepository locations;
    @Autowired private JpaStockBalanceRepository balances;
    @Autowired private JpaStockMovementRepository movements;
    @SpyBean private StockWriteService stockWriter;
    @SpyBean private ImmediateTransferUseCase transferUseCase;
    @MockBean private CurrentUserProvider currentUserProvider;

    @AfterAll
    void deleteTemporaryDatabase() {
        if (databasePath == null) return;
        try {
            if (dataSource instanceof HikariDataSource hikariDataSource) hikariDataSource.close();
            Files.deleteIfExists(databasePath);
            Files.deleteIfExists(Path.of(databasePath + "-journal"));
            Files.deleteIfExists(Path.of(databasePath + "-wal"));
            Files.deleteIfExists(Path.of(databasePath + "-shm"));
        } catch (IOException ignored) {
            // The isolated SQLite pool may release its files at context teardown.
        }
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void firstSingleProductTransferWithoutKeyPersistsOutInAndBalances() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("single", 1);

        JsonNode response = postTransfer(request(fixture, null, line(fixture.productIds().get(0), "3")));
        String transferId = response.path("transferId").asText();

        assertEquals("VALIDATED", response.path("status").asText());
        assertEquals(2, sqlMovementCountByTransferId(transferId));
        assertBalance(fixture.productIds().get(0), fixture.source(), 7.0);
        assertBalance(fixture.productIds().get(0), fixture.destination(), 3.0);

        String outKey = jdbcTemplate.queryForObject(
                "select idempotency_key from stock_movements where transfer_id = ? and type = 'TRANSFER_OUT'",
                String.class, transferId);
        String inKey = jdbcTemplate.queryForObject(
                "select idempotency_key from stock_movements where transfer_id = ? and type = 'TRANSFER_IN'",
                String.class, transferId);
        assertNotEquals(outKey, inKey);
        StockMovementJpa out = movements.findByIdempotencyKey(outKey).orElseThrow();
        StockMovementJpa in = movements.findByIdempotencyKey(inKey).orElseThrow();
        assertEquals("TRANSFER_OUT", out.getType());
        assertEquals("TRANSFER_IN", in.getType());
        assertEquals(3.0, out.getQuantite());
        assertEquals(3.0, in.getQuantite());
        assertEquals(fixture.source(), jdbcTemplate.queryForObject(
                "select l.code from stock_movements m "
                        + "join stock_locations l on l.id = m.from_location_id where m.id = ?",
                String.class, out.getId()));
        assertEquals(fixture.destination(), jdbcTemplate.queryForObject(
                "select l.code from stock_movements m "
                        + "join stock_locations l on l.id = m.to_location_id where m.id = ?",
                String.class, in.getId()));
    }

    @Test
    @Disabled("Historical A1 characterization: pre-fix no-key retry was silently ignored")
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void repeatingSingleProductTransferWithoutKeyReturnsValidatedButDoesNotWriteAgain() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("repeat-no-key", 1);
        TransferRequest request = request(fixture, null, line(fixture.productIds().get(0), "3"));

        JsonNode first = postTransfer(request);
        JsonNode second = postTransfer(request);
        String secondTransferId = second.path("transferId").asText();

        assertEquals("VALIDATED", first.path("status").asText());
        assertEquals("VALIDATED", second.path("status").asText());
        assertNotEquals(first.path("transferId").asText(), secondTransferId);
        assertEquals(0, sqlMovementCountByTransferId(secondTransferId));
        assertEquals(2, sqlTransferMovementCount(fixture.productIds().get(0)));
        assertBalance(fixture.productIds().get(0), fixture.source(), 7.0);
        assertBalance(fixture.productIds().get(0), fixture.destination(), 3.0);
    }

    @Test
    @Disabled("Historical A1 characterization: pre-fix request keys were applied to movements, not transfers")
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void explicitKeyRepeatAndDifferentOperationBothReturnValidatedWithoutMutation() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("explicit-key", 1);
        String key = "A1-" + UUID.randomUUID();
        String productId = fixture.productIds().get(0);

        JsonNode first = postTransfer(request(fixture, key, line(productId, "2")));
        JsonNode identicalRetry = postTransfer(request(fixture, key, line(productId, "2")));
        JsonNode changedOperation = postTransfer(requestTo(
                fixture, fixture.otherDestination(), key, line(productId, "1")));

        assertEquals("VALIDATED", identicalRetry.path("status").asText());
        assertEquals("VALIDATED", changedOperation.path("status").asText());
        assertNotEquals(first.path("transferId").asText(), identicalRetry.path("transferId").asText());
        assertNotEquals(first.path("transferId").asText(), changedOperation.path("transferId").asText());
        assertEquals(0, sqlMovementCountByTransferId(identicalRetry.path("transferId").asText()));
        assertEquals(0, sqlMovementCountByTransferId(changedOperation.path("transferId").asText()));
        assertEquals(2, sqlTransferMovementCount(productId));
        assertBalance(productId, fixture.source(), 8.0);
        assertBalance(productId, fixture.destination(), 2.0);
        assertNoBalanceRow(productId, fixture.otherDestination());
    }

    @Test
    @Disabled("Historical A1 characterization: pre-fix request key collided across products")
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void explicitKeyUsedForDifferentProductsCollidesAcrossRequests() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("cross-product", 2);
        String key = "A1-CROSS-" + UUID.randomUUID();

        JsonNode first = postTransfer(request(fixture, key, line(fixture.productIds().get(0), "2")));
        JsonNode second = postTransfer(request(fixture, key, line(fixture.productIds().get(1), "2")));
        String secondTransferId = second.path("transferId").asText();

        assertEquals("VALIDATED", second.path("status").asText());
        assertNotEquals(first.path("transferId").asText(), secondTransferId);
        assertEquals(0, sqlMovementCountByTransferId(secondTransferId));
        assertEquals(2, sqlTransferMovementCount(fixture.productIds().get(0)));
        assertEquals(0, sqlTransferMovementCount(fixture.productIds().get(1)));
        assertBalance(fixture.productIds().get(0), fixture.source(), 8.0);
        assertBalance(fixture.productIds().get(0), fixture.destination(), 2.0);
        assertBalance(fixture.productIds().get(1), fixture.source(), 10.0);
        assertNoBalanceRow(fixture.productIds().get(1), fixture.destination());
    }

    @Test
    @Disabled("Historical A1 characterization: pre-fix multi-line request wrote only its first line")
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void multiProductRequestWithKeyWritesOnlyFirstLineAndRetryWritesNothing() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("multi-product", 2);
        String key = "A1-MULTI-" + UUID.randomUUID();
        TransferRequest request = request(fixture, key,
                line(fixture.productIds().get(0), "2"),
                line(fixture.productIds().get(1), "4"));

        JsonNode first = postTransfer(request);
        String firstTransferId = first.path("transferId").asText();
        JsonNode retry = postTransfer(request);
        String retryTransferId = retry.path("transferId").asText();

        assertEquals("VALIDATED", first.path("status").asText());
        assertEquals(2, first.path("items").size());
        assertEquals(2, sqlMovementCountByTransferId(firstTransferId));
        assertEquals(0, sqlMovementCountByTransferId(retryTransferId));
        assertEquals(2, sqlTransferMovementCount(fixture.productIds().get(0)));
        assertEquals(0, sqlTransferMovementCount(fixture.productIds().get(1)));
        assertBalance(fixture.productIds().get(0), fixture.source(), 8.0);
        assertBalance(fixture.productIds().get(0), fixture.destination(), 2.0);
        assertBalance(fixture.productIds().get(1), fixture.source(), 10.0);
        assertNoBalanceRow(fixture.productIds().get(1), fixture.destination());
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void contractSameKeyAndSamePayloadReplaysOriginalTransfer() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("contract-replay", 1);
        String requestKey = "A1-REPLAY-" + UUID.randomUUID();
        TransferRequest request = request(fixture, requestKey,
                line(fixture.productIds().get(0), "2"));

        JsonNode first = postTransfer(request);
        MvcResult replayResult = performTransfer(request(fixture, requestKey,
                line(fixture.productIds().get(0), "2.00")));
        JsonNode replay = objectMapper.readTree(replayResult.getResponse().getContentAsString());
        String transferId = first.path("transferId").asText();

        assertEquals(201, replayResult.getResponse().getStatus());
        assertEquals(first, replay);
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from immediate_stock_transfer_operations where request_key = ?",
                Integer.class, requestKey));
        assertEquals(2, sqlMovementCountByTransferId(transferId));
        assertEquals(2, sqlTransferMovementCount(fixture.productIds().get(0)));
        assertBalance(fixture.productIds().get(0), fixture.source(), 8.0);
        assertBalance(fixture.productIds().get(0), fixture.destination(), 2.0);
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void contractSameKeyWithDifferentContentConflictsWithoutMutation() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("contract-conflict", 1);
        String key = "A1-CONFLICT-" + UUID.randomUUID();
        String productId = fixture.productIds().get(0);
        JsonNode first = postTransfer(request(fixture, key, line(productId, "2")));

        MvcResult conflict = performTransfer(requestTo(
                fixture, fixture.otherDestination(), key, line(productId, "1")));

        assertEquals(409, conflict.getResponse().getStatus());
        assertEquals(2, sqlMovementCountByTransferId(first.path("transferId").asText()));
        assertEquals(2, sqlTransferMovementCount(productId));
        assertBalance(productId, fixture.source(), 8.0);
        assertBalance(productId, fixture.destination(), 2.0);
        assertNoBalanceRow(productId, fixture.otherDestination());
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void legacyRequestKeyCannotReplayAsANewTransferAfterCutover() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("legacy-key", 1);
        String requestKey = "A1-LEGACY-" + UUID.randomUUID();
        String productId = fixture.productIds().get(0);
        String legacyTransferId = "LEGACY-" + UUID.randomUUID();

        assertTrue(stockWriter.writeStockChange(StockMovementCommand.builder()
                .id(UUID.randomUUID().toString())
                .produitId(productId)
                .sku(productId)
                .unite("piece")
                .localisationSource(fixture.source())
                .localisationDestination(fixture.destination())
                .quantite(BigDecimal.ONE)
                .type(MovementType.TRANSFER_OUT)
                .origin("TRANSFER")
                .originType(OriginType.TRANSFER)
                .originId(legacyTransferId)
                .transferId(legacyTransferId)
                .idempotencyKey(requestKey + "-OUT")
                .timestamp(LocalDateTime.now())
                .build()));

        MvcResult replay = performTransfer(request(fixture, requestKey, line(productId, "2")));

        assertEquals(409, replay.getResponse().getStatus());
        assertEquals(1, sqlMovementCountByTransferId(legacyTransferId));
        assertEquals(1, sqlTransferMovementCount(productId));
        assertBalance(productId, fixture.source(), 9.0);
        assertNoBalanceRow(productId, fixture.destination());
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from immediate_stock_transfer_operations where request_key = ?",
                Integer.class, requestKey));
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void contractRequestsWithoutKeyAreDistinctOperations() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("contract-no-key", 1);
        TransferRequest request = request(fixture, null, line(fixture.productIds().get(0), "2"));

        JsonNode first = postTransfer(request);
        JsonNode second = postTransfer(request);
        String firstId = first.path("transferId").asText();
        String secondId = second.path("transferId").asText();

        assertNotEquals(firstId, secondId);
        assertEquals(2, sqlMovementCountByTransferId(firstId));
        assertEquals(2, sqlMovementCountByTransferId(secondId));
        assertEquals(4, sqlTransferMovementCount(fixture.productIds().get(0)));
        assertBalance(fixture.productIds().get(0), fixture.source(), 6.0);
        assertBalance(fixture.productIds().get(0), fixture.destination(), 4.0);
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void contractMultiProductTransferWritesEveryLineAndReplaysAsOneOperation() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("contract-multi", 2);
        TransferRequest request = request(fixture, "A1-MULTI-CONTRACT-" + UUID.randomUUID(),
                line(fixture.productIds().get(0), "2"),
                line(fixture.productIds().get(1), "4"),
                line(fixture.productIds().get(0), "1"));

        JsonNode first = postTransfer(request);
        String transferId = first.path("transferId").asText();
        MvcResult replayResult = performTransfer(request);
        JsonNode replay = objectMapper.readTree(replayResult.getResponse().getContentAsString());

        assertEquals(3, first.path("items").size());
        assertEquals(6, sqlMovementCountByTransferId(transferId));
        assertEquals(6, jdbcTemplate.queryForObject(
                "select count(distinct idempotency_key) from stock_movements where transfer_id = ?",
                Integer.class, transferId));
        assertEquals(4, sqlTransferMovementCount(fixture.productIds().get(0)));
        assertEquals(2, sqlTransferMovementCount(fixture.productIds().get(1)));
        assertEquals(first, replay);
        assertEquals(6, sqlMovementCountByTransferId(replay.path("transferId").asText()));
        assertBalance(fixture.productIds().get(0), fixture.source(), 7.0);
        assertBalance(fixture.productIds().get(0), fixture.destination(), 3.0);
        assertBalance(fixture.productIds().get(1), fixture.source(), 6.0);
        assertBalance(fixture.productIds().get(1), fixture.destination(), 4.0);
    }

    @Test
    @Disabled("Historical A1 characterization: prevalidation happened after earlier stock writer calls")
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void characterizationLateAvailabilityFailureRollsBackEarlierLineWrites() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("late-stock-failure", 1);
        String productId = fixture.productIds().get(0);
        String key = "A1-LATE-STOCK-" + UUID.randomUUID();
        clearInvocations(stockWriter);

        MvcResult result = performTransfer(request(fixture, key,
                line(productId, "8"),
                line(productId, "5")));

        assertEquals(409, result.getResponse().getStatus());
        verify(stockWriter, times(2)).writeStockChange(any(StockMovementCommand.class));
        assertEquals(0, sqlTransferMovementCount(productId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from immediate_stock_transfer_operations where request_key = ?",
                Integer.class, key));
        assertBalance(productId, fixture.source(), 10.0);
        assertNoBalanceRow(productId, fixture.destination());
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void targetLateAvailabilityFailureIsRejectedBeforeAnyStockWrite() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("target-prevalidation", 1);
        String productId = fixture.productIds().get(0);
        String key = "A1-PREVALIDATE-" + UUID.randomUUID();
        clearInvocations(stockWriter);

        MvcResult result = performTransfer(request(fixture, key,
                line(productId, "8"),
                line(productId, "5")));

        assertEquals(409, result.getResponse().getStatus());
        verify(stockWriter, never()).writeStockChange(any(StockMovementCommand.class));
        assertEquals(0, sqlTransferMovementCount(productId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from immediate_stock_transfer_operations where request_key = ?",
                Integer.class, key));
        assertBalance(productId, fixture.source(), 10.0);
        assertNoBalanceRow(productId, fixture.destination());
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void characterizationConcurrentSameKeyAndPayloadHasOneDurableTransfer() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("same-key-race", 1);
        String productId = fixture.productIds().get(0);
        String key = "A1-RACE-SAME-" + UUID.randomUUID();
        TransferRequest request = request(fixture, key, line(productId, "2"));
        synchronizeTransferCalls(key);

        List<MvcResult> results = postConcurrently(request, request);
        List<Integer> statuses = results.stream().map(result -> result.getResponse().getStatus()).sorted().toList();

        assertEquals(List.of(201, 500), statuses);
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from immediate_stock_transfer_operations where request_key = ?",
                Integer.class, key));
        assertEquals(2, sqlTransferMovementCount(productId));
        assertBalance(productId, fixture.source(), 8.0);
        assertBalance(productId, fixture.destination(), 2.0);

        String winnerId = results.stream()
                .filter(result -> result.getResponse().getStatus() == 201)
                .map(this::responseTransferId)
                .findFirst()
                .orElseThrow();
        JsonNode replay = postTransfer(request);
        assertEquals(winnerId, replay.path("transferId").asText());
        assertEquals(2, sqlTransferMovementCount(productId));
    }

    @Test
    @WithMockUser(username = "s19-a1-admin", roles = "ADMIN")
    void characterizationConcurrentSameKeyDifferentPayloadDoesNotDoubleMutate() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-a1-admin");
        Fixture fixture = createFixture("different-payload-race", 1);
        String productId = fixture.productIds().get(0);
        String key = "A1-RACE-DIFFERENT-" + UUID.randomUUID();
        TransferRequest quantityTwo = request(fixture, key, line(productId, "2"));
        TransferRequest quantityThree = request(fixture, key, line(productId, "3"));
        synchronizeTransferCalls(key);

        List<MvcResult> results = postConcurrently(quantityTwo, quantityThree);
        List<Integer> statuses = results.stream().map(result -> result.getResponse().getStatus()).sorted().toList();

        assertEquals(List.of(201, 500), statuses);
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from immediate_stock_transfer_operations where request_key = ?",
                Integer.class, key));
        assertEquals(2, sqlTransferMovementCount(productId));
        double sourceBalance = sqlBalance(productId, fixture.source());
        double destinationBalance = sqlBalance(productId, fixture.destination());
        assertTrue((sourceBalance == 8.0 && destinationBalance == 2.0)
                || (sourceBalance == 7.0 && destinationBalance == 3.0));

        MvcResult quantityTwoReplay = performTransfer(quantityTwo);
        MvcResult quantityThreeReplay = performTransfer(quantityThree);
        List<Integer> replayStatuses = List.of(quantityTwoReplay.getResponse().getStatus(),
                quantityThreeReplay.getResponse().getStatus()).stream().sorted().toList();
        assertEquals(List.of(201, 409), replayStatuses);
        assertEquals(2, sqlTransferMovementCount(productId));
    }

    private void synchronizeTransferCalls(String requestKey) {
        CountDownLatch calls = new CountDownLatch(2);
        doAnswer(invocation -> {
            calls.countDown();
            if (!calls.await(10, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Both requests did not reach the transfer use case");
            }
            return invocation.callRealMethod();
        }).when(transferUseCase).execute(argThat(candidate -> candidate != null
                && requestKey.equals(candidate.requestKey())));
    }

    private List<MvcResult> postConcurrently(TransferRequest first, TransferRequest second) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<MvcResult> firstResult = executor.submit(() -> {
                ready.countDown();
                start.await();
                return performTransfer(first);
            });
            Future<MvcResult> secondResult = executor.submit(() -> {
                ready.countDown();
                start.await();
                return performTransfer(second);
            });
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            return List.of(firstResult.get(30, TimeUnit.SECONDS), secondResult.get(30, TimeUnit.SECONDS));
        } finally {
            executor.shutdownNow();
        }
    }

    private String responseTransferId(MvcResult result) {
        try {
            return objectMapper.readTree(result.getResponse().getContentAsString()).path("transferId").asText();
        } catch (IOException exception) {
            throw new IllegalStateException("Could not read concurrent transfer response", exception);
        }
    }

    private JsonNode postTransfer(TransferRequest request) throws Exception {
        MvcResult result = performTransfer(request);
        assertEquals(201, result.getResponse().getStatus());
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private MvcResult performTransfer(TransferRequest request) throws Exception {
        return mockMvc.perform(post("/api/admin/stock/transfers")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andReturn();
    }

    private Fixture createFixture(String prefix, int productCount) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        StockLocationJpa root = locations.findByCode("MAGASIN").orElseGet(() ->
                locations.saveAndFlush(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        root.setChildren(new ArrayList<>());

        String source = createStorageLocation(root, "A1-" + suffix + "-S");
        String destination = createStorageLocation(root, "A1-" + suffix + "-D");
        String otherDestination = createStorageLocation(root, "A1-" + suffix + "-X");
        List<String> productIds = new ArrayList<>();

        for (int index = 0; index < productCount; index++) {
            String productId = "A1-" + UUID.randomUUID().toString().substring(0, 8);
            ProductJpa product = new ProductJpa();
            product.setId(productId);
            product.setSku(productId);
            product.setNom("Immediate transfer characterization " + prefix + " " + index);
            product.setBaseUnit("piece");
            product.setActif(true);
            product.setDateCreation(LocalDateTime.now());
            products.saveAndFlush(product);

            boolean seeded = stockWriter.writeStockChange(StockMovementCommand.builder()
                    .id(UUID.randomUUID().toString())
                    .produitId(productId)
                    .sku(productId)
                    .unite("piece")
                    .localisationDestination(source)
                    .quantite(new BigDecimal("10"))
                    .type(MovementType.IN)
                    .origin("A1_TEST_SEED")
                    .originType(OriginType.INVENTORY)
                    .originId("A1-SEED-" + productId)
                    .idempotencyKey("A1-SEED-" + productId)
                    .timestamp(LocalDateTime.now())
                    .build());
            assertTrue(seeded);
            productIds.add(productId);
        }

        return new Fixture(productIds, source, destination, otherDestination);
    }

    private String createStorageLocation(StockLocationJpa root, String code) {
        StockLocationJpa location = locationFactory.createChild(root, code, LocationKind.STORAGE_AREA);
        return locations.saveAndFlush(location).getCode();
    }

    private TransferRequest request(Fixture fixture, String idempotencyKey, TransferItemRequest... items) {
        return requestTo(fixture, fixture.destination(), idempotencyKey, items);
    }

    private TransferRequest requestTo(
            Fixture fixture,
            String destination,
            String idempotencyKey,
            TransferItemRequest... items) {
        TransferRequest request = new TransferRequest();
        request.setFromLocationCode(fixture.source());
        request.setToLocationCode(destination);
        request.setIdempotencyKey(idempotencyKey);
        request.setItems(List.of(items));
        return request;
    }

    private TransferItemRequest line(String productId, String quantity) {
        TransferItemRequest line = new TransferItemRequest();
        line.setProductId(productId);
        line.setQuantity(new BigDecimal(quantity));
        return line;
    }

    private int sqlMovementCountByTransferId(String transferId) {
        return jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where transfer_id = ?", Integer.class, transferId);
    }

    private int sqlTransferMovementCount(String productId) {
        return jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where product_id = ? and type in ('TRANSFER_OUT','TRANSFER_IN')",
                Integer.class, productId);
    }

    private double sqlBalance(String productId, String locationCode) {
        return jdbcTemplate.queryForObject(
                "select b.current_quantity from stock_balances b "
                        + "join stock_locations l on l.id = b.location_id "
                        + "where b.product_id = ? and l.code = ?",
                Double.class, productId, locationCode);
    }

    private void assertBalance(String productId, String locationCode, double expected) {
        Double actual = sqlBalance(productId, locationCode);
        assertEquals(expected, actual);
        assertEquals(expected, balances.findByProductIdAndLocationCodeAndUnit(
                productId, locationCode, "piece").orElseThrow().getCurrentQuantity());
    }

    private void assertNoBalanceRow(String productId, String locationCode) {
        Integer count = jdbcTemplate.queryForObject(
                "select count(*) from stock_balances b "
                        + "join stock_locations l on l.id = b.location_id "
                        + "where b.product_id = ? and l.code = ?",
                Integer.class, productId, locationCode);
        assertEquals(0, count);
        assertFalse(balances.findByProductIdAndLocationCodeAndUnit(
                productId, locationCode, "piece").isPresent());
    }

    private record Fixture(List<String> productIds, String source, String destination, String otherDestination) {}
}

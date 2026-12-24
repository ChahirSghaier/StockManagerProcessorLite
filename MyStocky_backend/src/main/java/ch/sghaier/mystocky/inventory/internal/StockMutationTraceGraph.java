package ch.sghaier.mystocky.inventory.internal;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.stream.Collectors;

@Component
@Slf4j
public class StockMutationTraceGraph {

    private static final int MAX_TRACES = 5000;
    private final ConcurrentLinkedDeque<WriteTrace> traces = new ConcurrentLinkedDeque<>();

    public record WriteTrace(
        Instant timestamp,
        String productId,
        String locationCode,
        String operation,
        String originType,
        WritePathCategory category,
        WriteContext context,
        String threadName,
        String callStack
    ) {
        public String callerClass() {
            if (callStack == null || callStack.isEmpty()) return "";
            return callStack.contains(" -> ")
                ? callStack.substring(0, callStack.indexOf(" -> ")).contains(".")
                    ? callStack.substring(0, callStack.indexOf(" -> ")).split("\\.")[0]
                    : ""
                : "";
        }

        public String callerMethod() {
            if (callStack == null || callStack.isEmpty()) return "";
            String first = callStack.contains(" -> ")
                ? callStack.substring(0, callStack.indexOf(" -> "))
                : callStack;
            return first.contains(".") ? first.substring(first.indexOf(".") + 1) : first;
        }
    }

    public WriteTrace record(String productId, String locationCode, String operation,
                              String originType, WritePathCategory category, WriteContext context) {
        String stack = StackWalker.getInstance(StackWalker.Option.RETAIN_CLASS_REFERENCE)
            .walk(frames -> frames.skip(2).limit(6)
                .map(f -> f.getClassName().substring(f.getClassName().lastIndexOf('.') + 1) + "." + f.getMethodName())
                .collect(Collectors.joining(" -> ")));
        WriteTrace trace = new WriteTrace(Instant.now(), productId, locationCode,
            operation, originType, category, context,
            Thread.currentThread().getName(), stack);
        traces.addFirst(trace);
        while (traces.size() > MAX_TRACES) {
            traces.pollLast();
        }
        return trace;
    }

    public List<WriteTrace> getRecentTraces(int limit) {
        return traces.stream().limit(limit).collect(Collectors.toList());
    }

    public List<WriteTrace> getTracesForProduct(String productId, int limit) {
        return traces.stream()
            .filter(t -> productId.equals(t.productId()))
            .limit(limit)
            .collect(Collectors.toList());
    }

    public List<WriteTrace> getTracesByCategory(WritePathCategory category, int limit) {
        return traces.stream()
            .filter(t -> t.category() == category)
            .limit(limit)
            .collect(Collectors.toList());
    }

    public long getTraceCount() { return traces.size(); }
}

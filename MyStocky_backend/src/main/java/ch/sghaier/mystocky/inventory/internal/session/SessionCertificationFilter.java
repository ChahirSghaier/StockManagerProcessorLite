package ch.sghaier.mystocky.inventory.internal.session;

import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import org.springframework.stereotype.Component;
import java.util.List;
import java.util.stream.Collectors;

@Component
public class SessionCertificationFilter {

    /**
     * SESSION trace visibility rule:
     *
     *   Certification     ❌ excluded (drift, anomaly, stability variance)
     *   Projection         ✔ included (movements affect projection state)
     *   Audit log          ✔ included (full trace visibility)
     *   Debug tracing      ✔ included (WriteTrace graph)
     *   Anomaly dashboard  ✔ optional (toggle-configurable)
     *
     * This ensures session corrections never contaminate system stability
     * metrics while remaining fully observable for forensic analysis.
     */
    public boolean isSessionTrace(WriteTrace trace) {
        return trace.context() == WriteContext.SESSION;
    }

    public List<WriteTrace> filterNonSession(List<WriteTrace> traces) {
        return traces.stream()
            .filter(t -> !isSessionTrace(t))
            .collect(Collectors.toList());
    }

    public long countNonSession(List<WriteTrace> traces) {
        return traces.stream().filter(t -> !isSessionTrace(t)).count();
    }
}

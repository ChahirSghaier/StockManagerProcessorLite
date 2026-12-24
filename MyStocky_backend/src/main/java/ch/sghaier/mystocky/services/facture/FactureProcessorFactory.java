package ch.sghaier.mystocky.services.facture;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
public class FactureProcessorFactory {

    private final Map<TypeFacture, FactureProcessor> processors;

    public FactureProcessorFactory(List<FactureProcessor> processors) {
        this.processors = processors.stream()
                .collect(Collectors.toMap(FactureProcessor::getType, p -> p));
    }

    public FactureProcessor getProcessor(TypeFacture type) {
        if (type == null) {
            throw new IllegalArgumentException("Type facture obligatoire");
        }
        FactureProcessor processor = processors.get(type);
        if (processor == null) {
            throw new IllegalArgumentException("Type facture non supporte : " + type);
        }
        return processor;
    }
}

package ch.sghaier.mystocky.inventory.internal;

import org.springframework.stereotype.Component;

@Component
public class InventoryMutationClassifier {

    public WritePathCategory classify(String className, String methodName) {
        return InventoryWriteRegistry.classify(className, methodName);
    }

    public WritePathCategory classifyFromCallStack() {
        return StackWalker.getInstance(StackWalker.Option.RETAIN_CLASS_REFERENCE)
            .walk(frames -> frames
                .skip(2)
                .filter(f -> {
                    String cn = f.getClassName();
                    return cn.startsWith("ch.sghaier.mystocky")
                        && !cn.contains("inventory.internal")
                        && !cn.contains("$$EnhancerBySpring");
                })
                .findFirst()
                .map(f -> classify(
                    f.getClassName().substring(f.getClassName().lastIndexOf('.') + 1),
                    f.getMethodName()))
                .orElse(WritePathCategory.UNKNOWN_WRITE));
    }
}

package ch.sghaier.mystocky.inventory.internal.jpa;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.inventory.api.InventorySessionDisplayPort;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Component
@Profile("jpa")
public class JpaInventorySessionDisplayAdapter implements InventorySessionDisplayPort {
    private final JpaUserRepository users;
    private final JpaProductRepository products;

    public JpaInventorySessionDisplayAdapter(JpaUserRepository users, JpaProductRepository products) {
        this.users = users;
        this.products = products;
    }

    @Override
    public InventorySessionDisplayData load(String userId, Set<String> productIds) {
        String displayName = userId == null || userId.isBlank()
                ? null
                : users.findById(userId)
                        .map(user -> user.getNom() != null && !user.getNom().isBlank()
                                ? user.getNom()
                                : user.getUsername() != null ? user.getUsername() : user.getEmail())
                        .orElse(userId);
        Map<String, ProductDisplay> productDisplays = productIds.isEmpty()
                ? Map.of()
                : products.findAllById(productIds).stream()
                        .collect(Collectors.toMap(ProductJpa::getId,
                                product -> new ProductDisplay(product.getNom(), product.getSku()),
                                (first, ignored) -> first));
        return new InventorySessionDisplayData(displayName, productDisplays);
    }
}

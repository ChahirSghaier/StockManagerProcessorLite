package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.service.ServiceDefinitionResponse;
import ch.sghaier.mystocky.services.ServiceDefinitionService;
import java.util.List;
import ch.sghaier.mystocky.domain.entity.ServiceDefinitionJpa;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/services/definitions")
@RequiredArgsConstructor
public class ServiceDefinitionController {

    private final ServiceDefinitionService service;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<ServiceDefinitionResponse>> listAll(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize
    ) {
        return ResponseEntity.ok(service.findAllPaged(page, pageSize));
    }

    @GetMapping("/active")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<ServiceDefinitionResponse>> listActive(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize
    ) {
        return ResponseEntity.ok(service.findActivePaged(page, pageSize));
    }

    @GetMapping("/{code}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ServiceDefinitionJpa> findByCode(@PathVariable String code) {
        ServiceDefinitionJpa def = service.findByCode(code);
        if (def == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(def);
    }

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ServiceDefinitionJpa> create(@RequestBody ServiceDefinitionJpa def) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.save(def));
    }

    @PutMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ServiceDefinitionJpa> update(@PathVariable String id, @RequestBody ServiceDefinitionJpa def) {
        return ResponseEntity.ok(service.update(id, def));
    }

    @PutMapping("/bulk")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<List<ServiceDefinitionJpa>> saveAll(@RequestBody List<ServiceDefinitionJpa> defs) {
        return ResponseEntity.ok(service.saveAll(defs));
    }

    @DeleteMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> delete(@PathVariable String id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}

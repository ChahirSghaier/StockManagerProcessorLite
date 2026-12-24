package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerRepository;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.crm.CustomerResponse;
import ch.sghaier.mystocky.mappers.CustomerMapper;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class CustomerService {

    private final JpaCustomerRepository repo;
    private final CustomerMapper customerMapper;

    public PagedResponse<CustomerResponse> listAllPaged(int page, int pageSize) {
        Page<CustomerJpa> result = repo.findAll(PageRequest.of(page, pageSize, Sort.by(Sort.Direction.ASC, "fullName")));
        return PagedResponse.from(result.map(customerMapper::toResponse));
    }

    public PagedResponse<CustomerResponse> listActivePaged(int page, int pageSize) {
        Page<CustomerJpa> result = repo.findByActiveTrueOrderByFullNameAsc(PageRequest.of(page, pageSize));
        return PagedResponse.from(result.map(customerMapper::toResponse));
    }

    public Optional<CustomerJpa> getById(Long id) {
        return repo.findById(id);
    }

    public PagedResponse<CustomerResponse> searchPaged(String q, int page, int pageSize) {
        if (q == null || q.isBlank()) {
            Page<CustomerJpa> all = repo.findAll(PageRequest.of(page, pageSize, Sort.by(Sort.Direction.ASC, "fullName")));
            return PagedResponse.from(all.map(customerMapper::toResponse));
        }
        Page<CustomerJpa> result = repo.searchActive(q.trim(), PageRequest.of(page, pageSize, Sort.by(Sort.Direction.ASC, "fullName")));
        return PagedResponse.from(result.map(customerMapper::toResponse));
    }

    public CustomerJpa create(CustomerJpa customer) {
        customer.setId(null);
        if (customer.getActive() == null) customer.setActive(true);
        if (customer.getCode() == null || customer.getCode().isBlank()) {
            throw new IllegalArgumentException("Customer code is required");
        }
        if (repo.existsByCode(customer.getCode())) {
            throw new IllegalArgumentException("Code already exists: " + customer.getCode());
        }
        return repo.save(customer);
    }

    public CustomerJpa update(Long id, CustomerJpa update) {
        CustomerJpa existing = repo.findById(id)
                .orElseThrow(() -> new RuntimeException("Customer not found: " + id));
        existing.setFullName(update.getFullName());
        existing.setPhone(update.getPhone());
        existing.setEmail(update.getEmail());
        existing.setSegment(update.getSegment());
        existing.setLoyaltyLevel(update.getLoyaltyLevel());
        existing.setActive(update.getActive());
        if (update.getCode() != null && !update.getCode().equals(existing.getCode())) {
            if (repo.existsByCode(update.getCode())) {
                throw new IllegalArgumentException("Code already exists: " + update.getCode());
            }
            existing.setCode(update.getCode());
        }
        return repo.save(existing);
    }

    public void delete(Long id) {
        repo.deleteById(id);
    }
}

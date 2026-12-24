package ch.sghaier.mystocky.utilities;

import ch.sghaier.mystocky.dto.PagedResponse;
import org.springframework.data.domain.Page;

import java.util.List;

public final class ServiceHelpers {

    private ServiceHelpers() {}

    public static <T, R> PagedResponse<R> buildPagedResponse(
            Page<T> page,
            List<R> content
    ) {
        return PagedResponse.<R>builder()
                .content(content)
                .page(page.getNumber())
                .pageSize(page.getSize())
                .totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .hasNext(page.hasNext())
                .hasPrevious(page.hasPrevious())
                .build();
    }
}

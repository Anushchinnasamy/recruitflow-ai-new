package com.recruitflow.common.web;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

/**
 * A stable, explicit pagination shape rather than serializing Spring Data's Page
 * directly - recent Spring Data versions warn that PageImpl's own JSON shape isn't a
 * supported public contract. Moved here from Matching Service once Workflow Service
 * needed the identical thing for its audit endpoint.
 */
public record PagedResult<T>(List<T> content, int page, int size, long totalElements, int totalPages) {

    public static <E, T> PagedResult<T> from(Page<E> page, Function<E, T> mapper) {
        return new PagedResult<>(
            page.getContent().stream().map(mapper).toList(),
            page.getNumber(),
            page.getSize(),
            page.getTotalElements(),
            page.getTotalPages()
        );
    }
}

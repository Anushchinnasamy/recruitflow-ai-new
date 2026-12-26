package com.recruitflow.notification.web;

import com.recruitflow.common.web.PagedResult;
import com.recruitflow.notification.Notification;
import com.recruitflow.notification.NotificationRepository;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Notification Service", description = "Notification log - consumes matching.completed and decision.made, emails via SMTP. DoD: failures visible, not silent.")
@RestController
public class NotificationController {

    private final NotificationRepository repository;

    public NotificationController(NotificationRepository repository) {
        this.repository = repository;
    }

    /** HR/ADMIN notification log (all recipients). */
    @PreAuthorize("hasAnyRole('HR','ADMIN')")
    @GetMapping("/notifications")
    public PagedResult<NotificationResponse> list(
        @RequestParam(required = false) UUID jobId, @PageableDefault(size = 20) Pageable pageable) {
        Page<Notification> page = jobId != null
            ? repository.findByRelatedJobIdOrderByCreatedAtDesc(jobId, pageable)
            : repository.findAllByOrderByCreatedAtDesc(pageable);
        return PagedResult.from(page, NotificationResponse::from);
    }

    /** In-app inbox: notifications addressed to the caller (any role). */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/notifications/mine")
    public PagedResult<NotificationResponse> mine(
        Authentication authentication, @PageableDefault(size = 20) Pageable pageable) {
        return PagedResult.from(
            repository.findByRecipientEmailIgnoreCaseOrderByCreatedAtDesc(
                authentication.getName(), pageable),
            NotificationResponse::from);
    }

    @PreAuthorize("isAuthenticated()")
    @GetMapping("/notifications/mine/unread-count")
    public Map<String, Long> myUnreadCount(Authentication authentication) {
        return Map.of("unreadCount",
            repository.countByRecipientEmailIgnoreCaseAndReadFalse(authentication.getName()));
    }

    @Transactional
    @PreAuthorize("isAuthenticated()")
    @PostMapping("/notifications/mine/read-all")
    public ResponseEntity<Void> markMineAllRead(Authentication authentication) {
        repository.markAllReadFor(authentication.getName());
        return ResponseEntity.noContent().build();
    }

    /** Mark one of the caller's own notifications read; others' are untouched. */
    @Transactional
    @PreAuthorize("isAuthenticated()")
    @PostMapping("/notifications/mine/{id}/read")
    public ResponseEntity<Void> markMineRead(Authentication authentication, @PathVariable UUID id) {
        repository.findById(id)
            .filter(n -> n.getRecipientEmail().equalsIgnoreCase(authentication.getName()))
            .ifPresent(n -> {
                n.markRead();
                repository.save(n);
            });
        return ResponseEntity.noContent().build();
    }

    @Transactional
    @PreAuthorize("hasAnyRole('HR','ADMIN')")
    @PostMapping("/notifications/read-all")
    public ResponseEntity<Void> markAllRead() {
        repository.markAllRead();
        return ResponseEntity.noContent().build();
    }

    @Transactional
    @PreAuthorize("hasAnyRole('HR','ADMIN')")
    @PostMapping("/notifications/{id}/read")
    public ResponseEntity<Void> markRead(@PathVariable UUID id) {
        repository.findById(id).ifPresent(n -> {
            n.markRead();
            repository.save(n);
        });
        return ResponseEntity.noContent().build();
    }
}

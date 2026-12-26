package com.recruitflow.candidate.application;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ApplicationTimelineRepository extends JpaRepository<ApplicationTimeline, UUID> {

    List<ApplicationTimeline> findByApplicationIdOrderByCreatedAtAsc(UUID applicationId);

    List<ApplicationTimeline> findByApplicationIdInOrderByCreatedAtAsc(Collection<UUID> applicationIds);
}

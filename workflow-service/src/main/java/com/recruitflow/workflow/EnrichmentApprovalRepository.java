package com.recruitflow.workflow;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EnrichmentApprovalRepository extends JpaRepository<EnrichmentApproval, UUID> {
}

package com.recruitflow.matching.web;

import java.util.UUID;

public record SearchMatch(UUID candidateId, double similarity) {
}

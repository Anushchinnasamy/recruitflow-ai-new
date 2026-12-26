package com.recruitflow.candidate.web;

public record SeedResult(int inserted, int skippedAsDuplicate, int total) {
}

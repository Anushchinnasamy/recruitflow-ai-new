package com.recruitflow.workflow.auth;

import com.recruitflow.common.security.Role;

public record RegisterRequest(String name, String email, String password, Role role) {
}

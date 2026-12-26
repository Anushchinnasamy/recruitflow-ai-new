package com.recruitflow.workflow.auth;

/** token/tokenType as before, plus the authenticated user (candidate portal needs
 *  id/name/role immediately after register and login). */
public record LoginResponse(String token, String tokenType, UserResponse user) {

    public static LoginResponse of(String token, User user) {
        return new LoginResponse(token, "Bearer", UserResponse.from(user));
    }
}

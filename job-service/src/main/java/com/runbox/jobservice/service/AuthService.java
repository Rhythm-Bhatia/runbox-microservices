package com.runbox.jobservice.service;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.runbox.jobservice.model.AppUser;
import com.runbox.jobservice.repository.UserRepository;
import com.runbox.jobservice.security.JwtUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.Map;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final JwtUtil jwtUtil;
    
    @Value("${google.client.id}")
    private String googleClientId;

    public AuthService(UserRepository userRepository, JwtUtil jwtUtil) {
        this.userRepository = userRepository;
        this.jwtUtil = jwtUtil;
    }

    /**
     * Authenticates using a Google OIDC ID Token (credential).
     * Returns both an access token and a refresh token.
     */
    public Map<String, String> authenticateWithGoogle(String idTokenString) {
        if (idTokenString == null || idTokenString.isBlank()) {
            throw new IllegalArgumentException("Missing Google ID token");
        }

        try {
            GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), new GsonFactory())
                    .setAudience(Collections.singletonList(googleClientId))
                    .build();

            GoogleIdToken idToken = verifier.verify(idTokenString);
            if (idToken == null) {
                throw new RuntimeException("Invalid Google ID token");
            }

            GoogleIdToken.Payload payload = idToken.getPayload();
            String email = payload.getEmail();
            String name = (String) payload.get("name");
            String pictureUrl = (String) payload.get("picture");

            // Upsert the user in our database
            AppUser user = userRepository.findByEmail(email).orElseGet(() -> {
                AppUser newUser = new AppUser();
                newUser.setEmail(email);
                newUser.setName(name);
                newUser.setProfilePicture(pictureUrl);
                return newUser;
            });

            // Generate both tokens
            String accessToken = jwtUtil.generateToken(email);
            String refreshToken = jwtUtil.generateRefreshToken(email);

            // Store refresh token in the user record
            user.setRefreshToken(refreshToken);
            userRepository.save(user);

            return Map.of(
                "token", accessToken,
                "refreshToken", refreshToken,
                "name", name != null ? name : "",
                "email", email,
                "picture", pictureUrl != null ? pictureUrl : ""
            );

        } catch (Exception e) {
            throw new RuntimeException("Failed to verify Google ID token: " + e.getMessage(), e);
        }
    }

    /**
     * Refreshes the session using a valid refresh token.
     * Returns a new access token.
     */
    public String refreshSession(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new IllegalArgumentException("Missing refresh token");
        }

        // Validate the refresh token
        if (!jwtUtil.validateToken(refreshToken)) {
            throw new RuntimeException("Invalid or expired refresh token");
        }

        if (!jwtUtil.isRefreshToken(refreshToken)) {
            throw new RuntimeException("Token is not a refresh token");
        }

        String email = jwtUtil.extractUsername(refreshToken);

        // Verify the user exists and the refresh token matches
        AppUser user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));

        if (!refreshToken.equals(user.getRefreshToken())) {
            throw new RuntimeException("Refresh token has been revoked");
        }

        // Issue a new access token
        return jwtUtil.generateToken(email);
    }
}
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

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.Collections;

@Service
public class AuthService {

    @Value("${google.client.id}")
    private String clientId;

    private final UserRepository userRepository;
    private final JwtUtil jwtUtil;

    public AuthService(UserRepository userRepository, JwtUtil jwtUtil) {
        this.userRepository = userRepository;
        this.jwtUtil = jwtUtil;
    }

    public String authenticateWithGoogle(String idTokenString) {
        try {
            // 1. Setup the Google Verifier
            GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(
                    new NetHttpTransport(), new GsonFactory())
                    .setAudience(Collections.singletonList(clientId))
                    .build();

            // 2. Verify the token sent from Frontend
            GoogleIdToken idToken = verifier.verify(idTokenString);

            if (idToken != null) {
                GoogleIdToken.Payload payload = idToken.getPayload();

                // 3. Get User Info
                String email = payload.getEmail();
                String name = (String) payload.get("name");
                String pictureUrl = (String) payload.get("picture");

                // 4. Save or Update User in DB
                AppUser user = userRepository.findByEmail(email).orElseGet(() -> {
                    AppUser newUser = new AppUser();
                    newUser.setEmail(email);
                    newUser.setName(name);
                    newUser.setProfilePicture(pictureUrl);
                    return userRepository.save(newUser);
                });

                // 5. Generate RunBox Token
                return jwtUtil.generateToken(user.getEmail());
            } else {
                throw new RuntimeException("Invalid ID token");
            }
        } catch (GeneralSecurityException | IOException e) {
            throw new RuntimeException("Authentication failed: " + e.getMessage());
        }
    }
}
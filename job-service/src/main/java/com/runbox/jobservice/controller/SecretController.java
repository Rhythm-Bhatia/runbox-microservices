package com.runbox.jobservice.controller;

import com.runbox.jobservice.service.SecretService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/secrets")
public class SecretController {

    private final SecretService secretService;

    public SecretController(SecretService secretService) {
        this.secretService = secretService;
    }

    @PostMapping
    public ResponseEntity<?> addSecret(
            @RequestHeader("X-User-Email") String email,
            @RequestBody Map<String, String> payload) {
        try {
            String keyName = payload.get("keyName");
            String value = payload.get("value");
            
            if (keyName == null || value == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "Key name and value are required"));
            }
            
            secretService.saveSecret(email, keyName, value);
            return ResponseEntity.ok(Map.of("message", "Secret saved successfully"));
        } catch (Exception e) {
            return ResponseEntity.status(400).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> getSecrets(
            @RequestHeader("X-User-Email") String email) {
        return ResponseEntity.ok(secretService.getMaskedSecrets(email));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteSecret(
            @RequestHeader("X-User-Email") String email,
            @PathVariable Long id) {
        try {
            secretService.deleteSecret(id, email);
            return ResponseEntity.ok(Map.of("message", "Secret deleted"));
        } catch (Exception e) {
            return ResponseEntity.status(400).body(Map.of("error", e.getMessage()));
        }
    }
}

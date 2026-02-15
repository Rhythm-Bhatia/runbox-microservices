package com.runbox.jobservice.controller;

import com.runbox.jobservice.service.AuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/google")
    public ResponseEntity<Map<String, String>> googleLogin(@RequestBody Map<String, String> payload) {
        String token = payload.get("token");
        String runboxToken = authService.authenticateWithGoogle(token);

        return ResponseEntity.ok(Map.of("token", runboxToken));
    }
}
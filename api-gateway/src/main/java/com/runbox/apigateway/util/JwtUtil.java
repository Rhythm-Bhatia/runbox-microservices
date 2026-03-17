package com.runbox.apigateway.util;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.security.Key;

@Component
public class JwtUtil {

        @Value("${jwt.secret}")
        private String secret;

        public void validateToken(String token) {
                Jwts.parser()
                        .verifyWith((javax.crypto.SecretKey) getSignKey())
                        .build()
                        .parseSignedClaims(token);
        }

        private Key getSignKey() {
                byte[] keyBytes = Decoders.BASE64.decode(secret);
                return Keys.hmacShaKeyFor(keyBytes);
        }

        public Claims extractClaims(String token) {
                return Jwts.parser()
                        .verifyWith((javax.crypto.SecretKey) getSignKey())
                        .build()
                        .parseSignedClaims(token)
                        .getPayload();
        }
}
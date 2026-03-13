package com.runbox.apigateway.util;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Component;

import java.security.Key;

@Component
public class JwtUtil {

        // ⚠️ REPLACE THIS WITH THE SAME SECRET KEY FROM YOUR JOB-SERVICE!
        public static final String SECRET = "5367566B59703373367639792F423F4528482B4D6251655468576D5A71347437";

        public void validateToken(String token) {
                Jwts.parser()
                        .setSigningKey(getSignKey())
                        .build()
                        .parseClaimsJws(token);
        }

        private Key getSignKey() {
                byte[] keyBytes = Decoders.BASE64.decode(SECRET);
                return Keys.hmacShaKeyFor(keyBytes);
        }

        public Claims extractClaims(String token) {
                return Jwts.parser()
                        .setSigningKey(getSignKey())
                        .build()
                        .parseClaimsJws(token)
                        .getBody();
        }
}
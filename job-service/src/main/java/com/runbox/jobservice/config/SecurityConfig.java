package com.runbox.jobservice.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable()) // Disable CSRF for external access
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/auth/**").permitAll() // <--- CRITICAL: Allow Login!
                        .anyRequest().authenticated() // Block everything else
                );

        return http.build();
    }
}
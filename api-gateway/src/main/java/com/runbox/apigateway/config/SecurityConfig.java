package com.runbox.apigateway.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.web.server.SecurityWebFilterChain;

@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    public SecurityWebFilterChain springSecurityFilterChain(ServerHttpSecurity http) {
        http
                // 1. Tell Spring Security to use the CORS settings from application.yml
                .cors(Customizer.withDefaults()) 
                
                // 2. Disable CSRF to allow POST requests from React
                .csrf(csrf -> csrf.disable())    
                
                // 3. Let the Gateway routing filters handle all the protection logic
                .authorizeExchange(exchanges -> exchanges
                        .anyExchange().permitAll() 
                );
        return http.build();
    }
}
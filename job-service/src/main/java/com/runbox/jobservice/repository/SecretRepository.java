package com.runbox.jobservice.repository;

import com.runbox.jobservice.model.VaultSecret;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface SecretRepository extends JpaRepository<VaultSecret, Long> {
    List<VaultSecret> findByUserEmailOrderByCreatedAtDesc(String userEmail);
    Optional<VaultSecret> findByIdAndUserEmail(Long id, String userEmail);
    boolean existsByUserEmailAndKeyName(String userEmail, String keyName);
}

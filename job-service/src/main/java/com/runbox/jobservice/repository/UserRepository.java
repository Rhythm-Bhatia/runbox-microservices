package com.runbox.jobservice.repository;

import com.runbox.jobservice.model.AppUser; // <--- Import updated
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface UserRepository extends JpaRepository<AppUser, Long> {
    Optional<AppUser> findByEmail(String email);
}
package com.runbox.jobservice.repository;

import com.runbox.jobservice.model.UserQuota;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface UserQuotaRepository extends JpaRepository<UserQuota, String> {
}

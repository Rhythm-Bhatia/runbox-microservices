package com.runbox.jobservice.repository;

import com.runbox.jobservice.model.Dataset;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DatasetRepository extends JpaRepository<Dataset, Long> {
    List<Dataset> findByUserEmailOrderByUploadedAtDesc(String userEmail);
    boolean existsByUserEmailAndFileName(String userEmail, String fileName);
}

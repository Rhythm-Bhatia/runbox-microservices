package com.runbox.jobservice.repository;

import com.runbox.jobservice.model.Job;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface JobRepository extends JpaRepository<Job, Long> {

    // ERROR WAS HERE: You likely had (String userId)
    // FIX: Change String to Long
    List<Job> findByUserId(Long userId);

}
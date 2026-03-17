package com.runbox.jobservice.repository;

import com.runbox.jobservice.model.Job;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface JobRepository extends JpaRepository<Job, Long> {

    List<Job> findByUserEmailOrderBySubmittedAtDesc(String userEmail);

    @org.springframework.data.jpa.repository.Query("SELECT MAX(j.userJobNumber) FROM Job j WHERE j.userEmail = :userEmail")
    Integer findMaxUserJobNumberByUserEmail(@org.springframework.data.repository.query.Param("userEmail") String userEmail);

    List<Job> findAllByOrderBySubmittedAtDesc();

}
package com.runbox.jobservice.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Job {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_email")
    private String userEmail;

    @Column(name = "user_job_number")
    private Integer userJobNumber; // 1-based index per user

    @Column(columnDefinition = "TEXT")
    private String script;

    private String language; // python

    private String status; // QUEUED, RUNNING, COMPLETED, FAILED

    private Integer ramRequired;

    @Column(name = "dataset_name")
    private String datasetName;

    @Column(columnDefinition = "TEXT")
    private String output;

    @Column(name = "artifact_url")
    private String artifactUrl; // Path to zipped output artifacts

    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss")
    private LocalDateTime submittedAt;

    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss")
    private LocalDateTime finishedAt;

    @PrePersist
    protected void onCreate() {
        this.submittedAt = LocalDateTime.now();
    }
}
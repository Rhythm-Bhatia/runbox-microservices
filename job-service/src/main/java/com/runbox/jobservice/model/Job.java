package com.runbox.jobservice.model;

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

    // --- NEW FIELD ---
    @Column(name = "user_id")
    private Long userId;
    // -----------------

    @Column(columnDefinition = "TEXT")
    private String script;

    private String status; // QUEUED, RUNNING, COMPLETED, FAILED

    private Integer ramRequired;

    @Column(columnDefinition = "TEXT")
    private String output;

    private LocalDateTime submittedAt;

    @PrePersist
    protected void onCreate() {
        this.submittedAt = LocalDateTime.now();
    }
}
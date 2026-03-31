package com.runbox.jobservice.controller;

import com.runbox.jobservice.model.Job;
import com.runbox.jobservice.service.JobService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.File;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/jobs")
public class JobController {

    @Autowired
    private JobService jobService;

    /**
     * POST /jobs — Submit a new job execution request.
     */
    @PostMapping
    public Job createJob(@RequestBody Job request, @RequestHeader("X-User-Email") String email) {
        request.setUserEmail(email);
        request.setStatus("QUEUED");
        return jobService.scheduleJob(request);
    }

    /**
     * GET /jobs — List all jobs for the authenticated user.
     */
    @GetMapping
    public List<Job> getJobs(@RequestHeader("X-User-Email") String email) {
        return jobService.getUserJobs(email);
    }

    /**
     * GET /jobs/{id} — Fetch a single job by ID (for polling).
     */
    @GetMapping("/{id}")
    public Job getJob(@PathVariable("id") Long id) {
        return jobService.getJob(id);
    }

    /**
     * GET /jobs/{id}/download — Download the artifact zip for a specific job.
     * Verifies that the requesting user owns the job.
     */
    @GetMapping("/{id}/download")
    public ResponseEntity<?> downloadArtifact(
            @PathVariable("id") Long id,
            @RequestHeader("X-User-Email") String email) {

        Job job = jobService.getJob(id);

        if (job == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Job not found"));
        }

        // Verify ownership
        if (!email.equals(job.getUserEmail())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Access denied: you do not own this job"));
        }

        // Check if artifact exists
        if (job.getArtifactUrl() == null || job.getArtifactUrl().isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "No artifacts available for this job"));
        }

        File file = new File(job.getArtifactUrl());
        if (!file.exists()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Artifact file not found on server"));
        }

        Resource resource = new FileSystemResource(file);

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"job_" + id + "_artifacts.zip\"")
                .body(resource);
    }
}

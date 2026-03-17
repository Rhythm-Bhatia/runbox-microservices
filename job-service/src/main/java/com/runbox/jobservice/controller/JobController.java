package com.runbox.jobservice.controller;

import com.runbox.jobservice.model.Job;
import com.runbox.jobservice.service.JobService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import java.util.List;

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
}

package com.runbox.jobservice.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runbox.jobservice.model.Job;
import com.runbox.jobservice.model.JobMessage;
import com.runbox.jobservice.repository.JobRepository;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;

@Service
public class JobService {

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();

    public Job scheduleJob(Job job) {
        // Calculate the next userJobNumber
        Integer maxJobNumber = jobRepository.findMaxUserJobNumberByUserEmail(job.getUserEmail());
        int nextJobNumber = (maxJobNumber == null) ? 1 : maxJobNumber + 1;
        job.setUserJobNumber(nextJobNumber);

        Job savedJob = jobRepository.save(job);

        // Build the JobMessage DTO with resource limits
        JobMessage message = new JobMessage();
        message.setJobId(savedJob.getId().toString());
        message.setMemLimit("2g"); // FREE tier: 2 GB RAM cap per sandbox
        message.setDatasetName(savedJob.getDatasetName());

        try {
            String jsonPayload = objectMapper.writeValueAsString(message);
            rabbitTemplate.convertAndSend("job_queue", jsonPayload);
            System.out.println("Job ID " + savedJob.getId() + " (User Job #" + savedJob.getUserJobNumber() + ") sent to Queue with memLimit=" + message.getMemLimit());
        } catch (Exception e) {
            System.err.println("Failed to serialize JobMessage: " + e.getMessage());
            // Fallback: send plain job ID
            rabbitTemplate.convertAndSend("job_queue", savedJob.getId().toString());
        }

        return savedJob;
    }

    public List<Job> getUserJobs(String email) {
        return jobRepository.findByUserEmailOrderBySubmittedAtDesc(email);
    }

    public List<Job> getAllJobs() {
        return jobRepository.findAllByOrderBySubmittedAtDesc();
    }

    public Job getJob(Long id) {
        return jobRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Job not found with id: " + id));
    }
}

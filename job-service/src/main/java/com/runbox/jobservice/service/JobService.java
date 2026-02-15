package com.runbox.jobservice.service;

import com.runbox.jobservice.model.Job;
import com.runbox.jobservice.repository.JobRepository;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class JobService {

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    public Job scheduleJob(Job job) {
        Job savedJob = jobRepository.save(job);
        rabbitTemplate.convertAndSend("job_queue", savedJob.getId().toString());
        System.out.println("Job ID " + savedJob.getId() + " sent to Queue!");
        return savedJob;
    }

    public Job getJob(Long id) {
        return jobRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Job not found with id: " + id));
    }
}

package com.runbox.jobservice.model;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO sent to RabbitMQ containing the job ID and resource limits
 * for the worker's Docker sandbox execution.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class JobMessage {

    private String jobId;
    private String memLimit;
    private String datasetName;
}

package com.runbox.jobservice.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "user_quota")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class UserQuota {

    @Id
    @Column(name = "user_email", nullable = false)
    private String userEmail;

    @Column(name = "tier_type", nullable = false)
    private String tierType = "FREE";

    @Column(name = "storage_used_bytes", nullable = false)
    private Long storageUsedBytes = 0L;
}

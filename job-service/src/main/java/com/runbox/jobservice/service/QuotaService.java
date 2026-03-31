package com.runbox.jobservice.service;

import com.runbox.jobservice.exception.StorageQuotaExceededException;
import com.runbox.jobservice.model.UserQuota;
import com.runbox.jobservice.repository.UserQuotaRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class QuotaService {

    private static final long FREE_TIER_LIMIT_BYTES = 524_288_000L; // 500 MB

    @Autowired
    private UserQuotaRepository userQuotaRepository;

    /**
     * Checks if the user has enough storage quota for the given file size.
     * If yes, increments storageUsedBytes. If no, throws StorageQuotaExceededException.
     */
    @Transactional
    public void checkAndConsumeQuota(String userEmail, long fileSize) {
        UserQuota quota = userQuotaRepository.findById(userEmail)
                .orElseGet(() -> {
                    UserQuota newQuota = new UserQuota();
                    newQuota.setUserEmail(userEmail);
                    newQuota.setTierType("FREE");
                    newQuota.setStorageUsedBytes(0L);
                    return userQuotaRepository.save(newQuota);
                });

        long projectedUsage = quota.getStorageUsedBytes() + fileSize;

        if ("FREE".equals(quota.getTierType()) && projectedUsage > FREE_TIER_LIMIT_BYTES) {
            throw new StorageQuotaExceededException(projectedUsage, FREE_TIER_LIMIT_BYTES);
        }

        quota.setStorageUsedBytes(projectedUsage);
        userQuotaRepository.save(quota);
    }

    /**
     * Releases quota when a file is deleted.
     */
    @Transactional
    public void releaseQuota(String userEmail, long fileSize) {
        userQuotaRepository.findById(userEmail).ifPresent(quota -> {
            long newUsage = Math.max(0, quota.getStorageUsedBytes() - fileSize);
            quota.setStorageUsedBytes(newUsage);
            userQuotaRepository.save(quota);
        });
    }
}

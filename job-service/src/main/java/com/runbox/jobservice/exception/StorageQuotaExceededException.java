package com.runbox.jobservice.exception;

public class StorageQuotaExceededException extends RuntimeException {

    private final long currentUsageBytes;
    private final long limitBytes;

    public StorageQuotaExceededException(long currentUsageBytes, long limitBytes) {
        super(String.format(
                "Storage quota exceeded. Current usage: %d bytes, Limit: %d bytes (%.0f MB)",
                currentUsageBytes, limitBytes, limitBytes / (1024.0 * 1024.0)
        ));
        this.currentUsageBytes = currentUsageBytes;
        this.limitBytes = limitBytes;
    }

    public long getCurrentUsageBytes() {
        return currentUsageBytes;
    }

    public long getLimitBytes() {
        return limitBytes;
    }
}

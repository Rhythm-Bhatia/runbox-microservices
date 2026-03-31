package com.runbox.jobservice.service;

import com.runbox.jobservice.model.Dataset;
import com.runbox.jobservice.repository.DatasetRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;

@Service
public class DatasetService {

    @Autowired
    private DatasetRepository datasetRepository;

    @Autowired
    private QuotaService quotaService;

    private final String BASE_STORAGE_DIR = "storage/datasets";

    public Dataset uploadDataset(MultipartFile file, String userEmail) throws IOException {
        String fileName = file.getOriginalFilename();
        if (fileName == null || fileName.isEmpty()) {
            throw new IllegalArgumentException("File name cannot be empty");
        }

        long fileSize = file.getSize();

        // ── Quota Gate ──
        // Throws StorageQuotaExceededException if FREE tier limit is breached
        quotaService.checkAndConsumeQuota(userEmail, fileSize);

        // Create user-specific directory
        Path userDir = Paths.get(BASE_STORAGE_DIR, userEmail).toAbsolutePath().normalize();
        Files.createDirectories(userDir);

        // Save file to disk
        Path targetLocation = userDir.resolve(fileName);
        Files.copy(file.getInputStream(), targetLocation, StandardCopyOption.REPLACE_EXISTING);

        // Check if record already exists, update or create new
        Dataset dataset;
        if (datasetRepository.existsByUserEmailAndFileName(userEmail, fileName)) {
            dataset = datasetRepository.findByUserEmailOrderByUploadedAtDesc(userEmail).stream()
                    .filter(d -> d.getFileName().equals(fileName))
                    .findFirst()
                    .orElse(new Dataset());
        } else {
            dataset = new Dataset();
        }

        dataset.setUserEmail(userEmail);
        dataset.setFileName(fileName);
        dataset.setFilePath(targetLocation.toString());
        dataset.setFileSize(fileSize);
        
        return datasetRepository.save(dataset);
    }

    public List<Dataset> getUserDatasets(String userEmail) {
        return datasetRepository.findByUserEmailOrderByUploadedAtDesc(userEmail);
    }

    public void deleteDataset(Long id, String userEmail) throws IOException {
        Dataset dataset = datasetRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found"));

        if (!dataset.getUserEmail().equals(userEmail)) {
            throw new SecurityException("Unauthorized to delete this dataset");
        }

        // Delete from file system
        Path filePath = Paths.get(dataset.getFilePath());
        Files.deleteIfExists(filePath);

        // Release quota
        if (dataset.getFileSize() != null) {
            quotaService.releaseQuota(userEmail, dataset.getFileSize());
        }

        // Delete from DB
        datasetRepository.delete(dataset);
    }
}

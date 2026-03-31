package com.runbox.jobservice.controller;

import com.runbox.jobservice.exception.StorageQuotaExceededException;
import com.runbox.jobservice.model.Dataset;
import com.runbox.jobservice.service.DatasetService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/datasets")
public class DatasetController {

    @Autowired
    private DatasetService datasetService;

    @PostMapping("/upload")
    public ResponseEntity<?> uploadDataset(
            @RequestParam("file") MultipartFile file,
            @RequestHeader("X-User-Email") String email) {
        try {
            Dataset dataset = datasetService.uploadDataset(file, email);
            return ResponseEntity.ok(dataset);
        } catch (StorageQuotaExceededException e) {
            return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                    .body(Map.of("error", "Storage Limit Reached (500 MB). Upgrade to Pro to unlock more storage."));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping
    public ResponseEntity<List<Dataset>> getDatasets(@RequestHeader("X-User-Email") String email) {
        return ResponseEntity.ok(datasetService.getUserDatasets(email));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteDataset(
            @PathVariable("id") Long id,
            @RequestHeader("X-User-Email") String email) {
        try {
            datasetService.deleteDataset(id, email);
            return ResponseEntity.ok(Map.of("message", "Dataset deleted successfully"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}

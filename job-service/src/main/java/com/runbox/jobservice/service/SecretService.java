package com.runbox.jobservice.service;

import com.runbox.jobservice.model.VaultSecret;
import com.runbox.jobservice.repository.SecretRepository;
import com.runbox.jobservice.util.AESEncryptionUtil;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class SecretService {

    private final SecretRepository secretRepository;
    private final AESEncryptionUtil aesEncryptionUtil;

    public SecretService(SecretRepository secretRepository, AESEncryptionUtil aesEncryptionUtil) {
        this.secretRepository = secretRepository;
        this.aesEncryptionUtil = aesEncryptionUtil;
    }

    public VaultSecret saveSecret(String email, String keyName, String value) {
        if (secretRepository.existsByUserEmailAndKeyName(email, keyName)) {
            throw new RuntimeException("Secret with key name '" + keyName + "' already exists for this user.");
        }

        VaultSecret secret = new VaultSecret();
        secret.setUserEmail(email);
        secret.setKeyName(keyName);
        secret.setEncryptedValue(aesEncryptionUtil.encrypt(value));
        
        return secretRepository.save(secret);
    }

    public List<Map<String, Object>> getMaskedSecrets(String email) {
        return secretRepository.findByUserEmailOrderByCreatedAtDesc(email).stream()
                .map(s -> Map.of(
                        "id", (Object) s.getId(),
                        "keyName", (Object) s.getKeyName(),
                        "maskedValue", (Object) maskValue(aesEncryptionUtil.decrypt(s.getEncryptedValue()))
                ))
                .collect(Collectors.toList());
    }

    public void deleteSecret(Long id, String email) {
        VaultSecret secret = secretRepository.findByIdAndUserEmail(id, email)
                .orElseThrow(() -> new RuntimeException("Secret not found or access denied."));
        secretRepository.delete(secret);
    }

    private String maskValue(String plainValue) {
        if (plainValue == null || plainValue.length() <= 4) {
            return "••••••••";
        }
        String lastChars = plainValue.substring(plainValue.length() - 3);
        return "••••••••" + lastChars;
    }
}

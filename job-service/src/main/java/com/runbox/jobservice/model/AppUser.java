package com.runbox.jobservice.model;




import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Entity
@Table(name = "app_user") // "user" is a reserved word in SQL, so we use "app_user"
@Data
@NoArgsConstructor
@AllArgsConstructor
public class AppUser {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String email; // This will be the Google Email

    private String name;

    private String profilePicture; // URL from Google

    @Column(columnDefinition = "TEXT")
    private String refreshToken; // Hashed refresh token for long sessions

    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
    }
}

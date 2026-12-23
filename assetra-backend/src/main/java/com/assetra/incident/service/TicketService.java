package com.assetra.incident.service;

import com.assetra.incident.dto.*;
import com.assetra.incident.entity.*;
import com.assetra.incident.repository.*;
import com.assetra.notification.service.NotificationService;
import com.assetra.shared.entity.User;
import com.assetra.shared.enums.NotificationType;
import com.assetra.shared.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TicketService {

    private final TicketRepository ticketRepository;
    private final TicketImageRepository ticketImageRepository;
    private final CommentRepository commentRepository;
    private final NotificationService notificationService;
    private final UserRepository userRepository;

    private final String uploadDir = "uploads/tickets/";

    private void notifySafe(UUID recipientId, NotificationType type,
                            String message, UUID referenceId, String referenceType) {
        if (recipientId == null) return;
        try {
            notificationService.createNotification(
                recipientId, type, message, referenceId, referenceType
            );
        } catch (Exception ignored) {
            // Do not fail ticket operations if notification persistence fails
        }
    }

    public TicketResponseDTO createTicket(TicketRequestDTO dto, UUID userId,
                                          List<MultipartFile> files) throws IOException {
        if (files != null && files.size() > 3) {
            throw new RuntimeException("Maximum 3 attachments allowed");
        }

        Ticket ticket = new Ticket();
        ticket.setUserId(userId);
        ticket.setUserName(dto.getUserName()); // ← NEW: save name
        ticket.setResourceId(dto.getResourceId());
        ticket.setCategory(dto.getCategory());
        ticket.setDescription(dto.getDescription());
        ticket.setPriority(dto.getPriority());
        ticket.setContactDetails(dto.getContactDetails());
        ticket.setStatus("OPEN");
        ticket.setCreatedAt(LocalDateTime.now());
        Ticket saved = ticketRepository.save(ticket);

        if (files != null) {
            for (MultipartFile file : files) {
                saveImage(file, saved);
            }
        }

        // Notify all technicians about the new reported ticket
        try {
            List<User> technicians = userRepository.findByRole("TECHNICIAN");
            for (User tech : technicians) {
                if (!tech.getId().equals(userId)) {
                    notifySafe(
                        tech.getId(),
                        NotificationType.TICKET_UPDATED,
                        "New " + saved.getPriority() + " ticket reported: " + saved.getCategory(),
                        saved.getId(),
                        "TICKET"
                    );
                }
            }
        } catch (Exception ignored) {
            // Do not fail ticket creation if technician lookup fails
        }

        return mapToDTO(saved);
    }

    private void saveImage(MultipartFile file, Ticket ticket) throws IOException {
        Path uploadPath = Paths.get(uploadDir);
        if (!Files.exists(uploadPath)) Files.createDirectories(uploadPath);
        String fileName = System.currentTimeMillis() + "_" + file.getOriginalFilename();
        Path filePath = uploadPath.resolve(fileName);
        Files.copy(file.getInputStream(), filePath, StandardCopyOption.REPLACE_EXISTING);

        TicketImage image = new TicketImage();
        image.setTicket(ticket);
        image.setFilePath(filePath.toString());
        image.setUploadedAt(LocalDateTime.now());
        ticketImageRepository.save(image);
    }

    public List<TicketResponseDTO> getAllTickets() {
        return ticketRepository.findAll().stream()
                .map(this::mapToDTO).collect(Collectors.toList());
    }

    public List<TicketResponseDTO> getMyTickets(UUID userId) {
        return ticketRepository.findByUserId(userId).stream()
                .map(this::mapToDTO).collect(Collectors.toList());
    }

    public TicketResponseDTO getTicketById(UUID id) {
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Ticket not found"));
        return mapToDTO(ticket);
    }

    public TicketResponseDTO assignTechnician(UUID ticketId, UUID technicianId) {
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new RuntimeException("Ticket not found"));
        ticket.setAssignedTo(technicianId);
        ticket.setStatus("IN_PROGRESS");
        ticket.setAssignedAt(LocalDateTime.now());
        Ticket saved = ticketRepository.save(ticket);

        notifySafe(
            saved.getUserId(),
            NotificationType.TICKET_UPDATED,
            "Your ticket is now IN_PROGRESS — a technician has been assigned.",
            saved.getId(),
            "TICKET"
        );

        // Notify the assigned technician
        if (!technicianId.equals(saved.getUserId())) {
            notifySafe(
                technicianId,
                NotificationType.TICKET_UPDATED,
                "Ticket assigned to you (" + saved.getPriority() + "): " + saved.getCategory(),
                saved.getId(),
                "TICKET"
            );
        }

        return mapToDTO(saved);
    }

    public TicketResponseDTO updateStatus(UUID ticketId, String status,
                                          String notes, String reason) {
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new RuntimeException("Ticket not found"));
        ticket.setStatus(status);
        if (notes != null) ticket.setResolutionNotes(notes);
        if (reason != null) ticket.setRejectionReason(reason);
        if ("RESOLVED".equals(status) && ticket.getResolvedAt() == null) {
            ticket.setResolvedAt(LocalDateTime.now());
        }
        Ticket saved = ticketRepository.save(ticket);

        notifySafe(
            saved.getUserId(),
            NotificationType.TICKET_UPDATED,
            "Your ticket status has been updated to: " + status,
            saved.getId(),
            "TICKET"
        );

        // Keep assigned technician notified of status updates when distinct from reporter
        if (saved.getAssignedTo() != null && !saved.getAssignedTo().equals(saved.getUserId())) {
            notifySafe(
                saved.getAssignedTo(),
                NotificationType.TICKET_UPDATED,
                "Ticket status updated to " + status + ": " + saved.getCategory(),
                saved.getId(),
                "TICKET"
            );
        }

        return mapToDTO(saved);
    }

    public CommentResponseDTO addComment(UUID ticketId, UUID userId, String content) {
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new RuntimeException("Ticket not found"));
        Comment comment = new Comment();
        comment.setTicket(ticket);
        comment.setUserId(userId);
        comment.setContent(content);
        comment.setCreatedAt(LocalDateTime.now());
        comment.setUpdatedAt(LocalDateTime.now());
        CommentResponseDTO saved = mapCommentToDTO(commentRepository.save(comment));

        if (!userId.equals(ticket.getUserId())) {
            notifySafe(
                ticket.getUserId(),
                NotificationType.COMMENT_ADDED,
                "A new comment was added to your ticket.",
                ticket.getId(),
                "TICKET"
            );
        }

        // Notify the assigned technician if someone else commented
        if (ticket.getAssignedTo() != null
                && !userId.equals(ticket.getAssignedTo())
                && !ticket.getAssignedTo().equals(ticket.getUserId())) {
            notifySafe(
                ticket.getAssignedTo(),
                NotificationType.COMMENT_ADDED,
                "New comment on ticket: " + ticket.getCategory(),
                ticket.getId(),
                "TICKET"
            );
        }

        return saved;
    }

    public CommentResponseDTO updateComment(UUID commentId, UUID userId, String content) {
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new RuntimeException("Comment not found"));
        if (!comment.getUserId().equals(userId)) {
            throw new RuntimeException("You can only edit your own comments");
        }
        comment.setContent(content);
        comment.setUpdatedAt(LocalDateTime.now());
        return mapCommentToDTO(commentRepository.save(comment));
    }

    public void deleteComment(UUID commentId, UUID userId) {
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new RuntimeException("Comment not found"));
        if (!comment.getUserId().equals(userId)) {
            throw new RuntimeException("You can only delete your own comments");
        }
        commentRepository.delete(comment);
    }

    public List<CommentResponseDTO> getComments(UUID ticketId) {
        return commentRepository.findByTicketId(ticketId).stream()
                .map(this::mapCommentToDTO).collect(Collectors.toList());
    }

    private TicketResponseDTO mapToDTO(Ticket t) {
        TicketResponseDTO dto = new TicketResponseDTO();
        dto.setId(t.getId());
        dto.setUserId(t.getUserId());
        dto.setUserName(t.getUserName()); // ← NEW: map name
        dto.setResourceId(t.getResourceId());
        dto.setCategory(t.getCategory());
        dto.setDescription(t.getDescription());
        dto.setPriority(t.getPriority());
        dto.setContactDetails(t.getContactDetails());
        dto.setStatus(t.getStatus());
        dto.setRejectionReason(t.getRejectionReason());
        dto.setAssignedTo(t.getAssignedTo());
        dto.setResolutionNotes(t.getResolutionNotes());
        dto.setCreatedAt(t.getCreatedAt());
        dto.setAssignedAt(t.getAssignedAt());
        dto.setResolvedAt(t.getResolvedAt());
        return dto;
    }

    private CommentResponseDTO mapCommentToDTO(Comment c) {
        CommentResponseDTO dto = new CommentResponseDTO();
        dto.setId(c.getId());
        dto.setTicketId(c.getTicket().getId());
        dto.setUserId(c.getUserId());
        dto.setContent(c.getContent());
        dto.setCreatedAt(c.getCreatedAt());
        dto.setUpdatedAt(c.getUpdatedAt());
        return dto;
    }
}
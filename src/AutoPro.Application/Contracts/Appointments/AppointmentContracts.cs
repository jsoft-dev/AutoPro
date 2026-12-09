using AutoPro.Domain.Enums;

namespace AutoPro.Application.Contracts.Appointments;

public record AppointmentAdminListItemResponse(
    Guid Id,
    DateTime ScheduledStartUtc,
    DateTime? ScheduledEndUtc,
    AppointmentStatus Status,
    string CustomerName,
    string CustomerPhone,
    string? PlateNumber,
    JobType? JobType,
    string JobTypeLabel,
    string? Notes);

public record AppointmentAdminDetailResponse(
    Guid Id,
    Guid CustomerId,
    string CustomerName,
    string CustomerPhone,
    Guid? VehicleId,
    string? PlateNumber,
    JobType? JobType,
    string? JobTypeOtherDescription,
    string JobTypeLabel,
    decimal? CustomServiceChargeLkr,
    string? Notes,
    DateTime ScheduledStartUtc,
    DateTime? ScheduledEndUtc,
    AppointmentStatus Status,
    DateTime CreatedAtUtc,
    DateTime? UpdatedAtUtc,
    string CreatedByDisplayName,
    DateTime? CancelledAtUtc,
    string? CancelledByDisplayName);

public record CreateAppointmentRequest(
    Guid CustomerId,
    Guid? VehicleId,
    JobType? JobType,
    string? JobTypeOtherDescription,
    decimal? CustomServiceChargeLkr,
    string? Notes,
    DateTime ScheduledStartUtc,
    DateTime? ScheduledEndUtc);

public record UpdateAppointmentRequest(
    Guid CustomerId,
    Guid? VehicleId,
    JobType? JobType,
    string? JobTypeOtherDescription,
    decimal? CustomServiceChargeLkr,
    string? Notes,
    DateTime ScheduledStartUtc,
    DateTime? ScheduledEndUtc);
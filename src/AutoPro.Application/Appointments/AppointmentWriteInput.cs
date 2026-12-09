using AutoPro.Domain.Enums;

namespace AutoPro.Application.Appointments;

public record AppointmentWriteInput(
    Guid CustomerId,
    Guid? VehicleId,
    Guid? VehicleCustomerId,
    JobType? JobType,
    string? JobTypeOtherDescription,
    decimal? CustomServiceChargeLkr,
    string? Notes,
    DateTime ScheduledStartUtc,
    DateTime? ScheduledEndUtc,
    AppointmentStatus? ExistingStatus = null);
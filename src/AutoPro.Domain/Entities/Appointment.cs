using AutoPro.Domain.Enums;

namespace AutoPro.Domain.Entities;

public class Appointment
{
    public Guid Id { get; set; }

    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;

    public Guid? VehicleId { get; set; }
    public Vehicle? Vehicle { get; set; }

    public JobType? JobType { get; set; }
    public string? JobTypeOtherDescription { get; set; }
    public decimal? CustomServiceChargeLkr { get; set; }
    public string? Notes { get; set; }

    public DateTime ScheduledStartUtc { get; set; }
    public DateTime? ScheduledEndUtc { get; set; }

    public AppointmentStatus Status { get; set; }

    public Guid CreatedByUserId { get; set; }
    public StaffUser CreatedByUser { get; set; } = null!;

    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }

    public DateTime? CancelledAtUtc { get; set; }
    public Guid? CancelledByUserId { get; set; }
    public StaffUser? CancelledByUser { get; set; }
}
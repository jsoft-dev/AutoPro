using AutoPro.Domain.Enums;

namespace AutoPro.Domain.Entities;

public class Quotation
{
    public Guid Id { get; set; }
    public string QuotationNumber { get; set; } = string.Empty;

    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;

    public Guid? VehicleId { get; set; }
    public Vehicle? Vehicle { get; set; }

    public JobType? JobType { get; set; }
    public string? JobTypeOtherDescription { get; set; }
    public decimal? CustomServiceChargeLkr { get; set; }
    /// <summary>Service charge snapshot at save time for stable reprints.</summary>
    public decimal ServiceChargeLkr { get; set; }
    public string? Notes { get; set; }

    public Guid CreatedByUserId { get; set; }
    public StaffUser CreatedByUser { get; set; } = null!;

    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }

    public ICollection<QuotationLine> Lines { get; set; } = new List<QuotationLine>();
}
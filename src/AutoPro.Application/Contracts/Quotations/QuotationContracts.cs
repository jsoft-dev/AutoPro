using AutoPro.Domain.Enums;

namespace AutoPro.Application.Contracts.Quotations;

public record QuotationAdminListItemResponse(
    Guid Id,
    string QuotationNumber,
    string CustomerName,
    string? PlateNumber,
    JobType? JobType,
    string JobTypeLabel,
    decimal TotalLkr,
    DateTime CreatedAtUtc);

public record QuotationLineResponse(
    Guid Id,
    PurchaseSource Source,
    Guid? InventoryItemId,
    string? PartNumber,
    string Description,
    decimal Quantity,
    decimal UnitPrice,
    string? VendorName,
    int SortOrder);

public record QuotationAdminDetailResponse(
    Guid Id,
    string QuotationNumber,
    Guid CustomerId,
    string CustomerName,
    string CustomerPhone,
    Guid? VehicleId,
    string? PlateNumber,
    JobType? JobType,
    string? JobTypeOtherDescription,
    string JobTypeLabel,
    decimal? CustomServiceChargeLkr,
    decimal ServiceChargeLkr,
    string? Notes,
    decimal TotalLkr,
    DateTime CreatedAtUtc,
    DateTime? UpdatedAtUtc,
    string CreatedByDisplayName,
    IReadOnlyList<QuotationLineResponse> Lines);

public record QuotationLineWriteRequest(
    PurchaseSource Source,
    Guid? InventoryItemId,
    string Description,
    decimal Quantity,
    decimal UnitPrice,
    string? VendorName);

public record CreateQuotationRequest(
    Guid CustomerId,
    Guid? VehicleId,
    JobType? JobType,
    string? JobTypeOtherDescription,
    decimal? CustomServiceChargeLkr,
    string? Notes,
    IReadOnlyList<QuotationLineWriteRequest> Lines);

public record UpdateQuotationRequest(
    Guid CustomerId,
    Guid? VehicleId,
    JobType? JobType,
    string? JobTypeOtherDescription,
    decimal? CustomServiceChargeLkr,
    string? Notes,
    IReadOnlyList<QuotationLineWriteRequest> Lines);
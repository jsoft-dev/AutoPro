using System.Security.Claims;
using AutoPro.Application.Contracts.Common;
using AutoPro.Application.Contracts.Quotations;
using AutoPro.Application.Quotations;
using AutoPro.Domain.Entities;
using AutoPro.Domain.Enums;
using AutoPro.Domain.Services;
using AutoPro.Infrastructure.Persistence;
using AutoPro.Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AutoPro.Api.Controllers;

[ApiController]
[Authorize(Roles = "AdministrativeOfficer")]
[Route("api/v1/admin/quotations")]
public class AdminQuotationsController(
    AutoProDbContext db,
    QuotationNumberGenerator quotationNumbers) : ControllerBase
{
    private Guid CurrentUserId =>
        Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<ActionResult<PagedResult<QuotationAdminListItemResponse>>> List(
        [FromQuery] string? q,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Quotations.AsNoTracking()
            .Include(x => x.Customer)
            .Include(x => x.Vehicle)
            .Include(x => x.Lines)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(x =>
                EF.Functions.ILike(x.QuotationNumber, $"%{term}%") ||
                EF.Functions.ILike(x.Customer.FullName, $"%{term}%") ||
                EF.Functions.ILike(x.Customer.Phone, $"%{term}%") ||
                (x.Vehicle != null && EF.Functions.ILike(x.Vehicle.PlateNumber, $"%{term}%")));
        }

        var totalCount = await query.CountAsync(ct);
        var rows = await query
            .OrderByDescending(x => x.CreatedAtUtc)
            .ThenByDescending(x => x.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = rows.Select(ToListItem).ToList();
        return Ok(new PagedResult<QuotationAdminListItemResponse>(items, page, pageSize, totalCount));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<QuotationAdminDetailResponse>> GetById(Guid id, CancellationToken ct)
    {
        var quotation = await LoadDetailQuery().FirstOrDefaultAsync(q => q.Id == id, ct);
        if (quotation is null) return NotFound(new { message = "Quotation not found." });
        return Ok(ToDetail(quotation));
    }

    [HttpPost]
    public async Task<ActionResult<QuotationAdminDetailResponse>> Create(
        [FromBody] CreateQuotationRequest request,
        CancellationToken ct)
    {
        var validation = await ValidateWriteAsync(request, ct);
        if (validation.Error is not null)
            return BadRequest(new { message = validation.Error });

        var quotation = new Quotation
        {
            Id = Guid.NewGuid(),
            QuotationNumber = await quotationNumbers.NextAsync(ct),
            CustomerId = request.CustomerId,
            VehicleId = request.VehicleId,
            JobType = request.JobType,
            JobTypeOtherDescription = QuotationJobTypeFields.OtherDescription(request.JobType, request.JobTypeOtherDescription),
            CustomServiceChargeLkr = QuotationJobTypeFields.CustomServiceCharge(request.JobType, request.CustomServiceChargeLkr),
            ServiceChargeLkr = validation.ServiceChargeLkr,
            Notes = TrimOrNull(request.Notes),
            CreatedByUserId = CurrentUserId,
            CreatedAtUtc = DateTime.UtcNow,
        };

        foreach (var line in validation.Lines!)
            quotation.Lines.Add(line);

        db.Quotations.Add(quotation);
        await db.SaveChangesAsync(ct);

        var created = await LoadDetailQuery().FirstAsync(q => q.Id == quotation.Id, ct);
        return CreatedAtAction(nameof(GetById), new { id = quotation.Id }, ToDetail(created));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<QuotationAdminDetailResponse>> Update(
        Guid id,
        [FromBody] UpdateQuotationRequest request,
        CancellationToken ct)
    {
        var quotation = await db.Quotations.FirstOrDefaultAsync(q => q.Id == id, ct);
        if (quotation is null) return NotFound(new { message = "Quotation not found." });

        var validation = await ValidateWriteAsync(request, ct);
        if (validation.Error is not null)
            return BadRequest(new { message = validation.Error });

        quotation.CustomerId = request.CustomerId;
        quotation.VehicleId = request.VehicleId;
        quotation.JobType = request.JobType;
        quotation.JobTypeOtherDescription = QuotationJobTypeFields.OtherDescription(request.JobType, request.JobTypeOtherDescription);
        quotation.CustomServiceChargeLkr = QuotationJobTypeFields.CustomServiceCharge(request.JobType, request.CustomServiceChargeLkr);
        quotation.ServiceChargeLkr = validation.ServiceChargeLkr;
        quotation.Notes = TrimOrNull(request.Notes);
        quotation.UpdatedAtUtc = DateTime.UtcNow;

        await db.QuotationLines.Where(l => l.QuotationId == id).ExecuteDeleteAsync(ct);

        foreach (var line in validation.Lines!)
        {
            line.QuotationId = quotation.Id;
            db.QuotationLines.Add(line);
        }

        await db.SaveChangesAsync(ct);

        var updated = await LoadDetailQuery().FirstAsync(q => q.Id == id, ct);
        return Ok(ToDetail(updated));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var deleted = await db.Quotations.Where(q => q.Id == id).ExecuteDeleteAsync(ct);
        if (deleted == 0) return NotFound(new { message = "Quotation not found." });
        return NoContent();
    }

    private IQueryable<Quotation> LoadDetailQuery() =>
        db.Quotations.AsNoTracking()
            .Include(q => q.Customer)
            .Include(q => q.Vehicle)
            .Include(q => q.CreatedByUser)
            .Include(q => q.Lines).ThenInclude(l => l.InventoryItem);

    private async Task<WriteValidationResult> ValidateWriteAsync(
        CreateQuotationRequest request,
        CancellationToken ct)
    {
        var vehicleCustomerId = await ResolveVehicleCustomerIdAsync(request.VehicleId, ct);
        if (request.VehicleId is Guid vehicleId && vehicleCustomerId is null)
            return WriteValidationResult.Fail("The selected vehicle was not found.");

        var headerError = QuotationHeaderValidator.Validate(
            request.CustomerId,
            request.VehicleId,
            vehicleCustomerId,
            request.JobType,
            request.JobTypeOtherDescription,
            request.CustomServiceChargeLkr);
        if (headerError is not null)
            return WriteValidationResult.Fail(headerError);

        var customerExists = await db.Customers.AsNoTracking()
            .AnyAsync(c => c.Id == request.CustomerId, ct);
        if (!customerExists)
            return WriteValidationResult.Fail("Customer was not found.");

        return await BuildLinesAndChargeAsync(
            request.JobType,
            request.CustomServiceChargeLkr,
            request.Lines,
            ct);
    }

    private async Task<WriteValidationResult> ValidateWriteAsync(
        UpdateQuotationRequest request,
        CancellationToken ct)
    {
        var vehicleCustomerId = await ResolveVehicleCustomerIdAsync(request.VehicleId, ct);
        if (request.VehicleId is Guid vehicleId && vehicleCustomerId is null)
            return WriteValidationResult.Fail("The selected vehicle was not found.");

        var headerError = QuotationHeaderValidator.Validate(
            request.CustomerId,
            request.VehicleId,
            vehicleCustomerId,
            request.JobType,
            request.JobTypeOtherDescription,
            request.CustomServiceChargeLkr);
        if (headerError is not null)
            return WriteValidationResult.Fail(headerError);

        var customerExists = await db.Customers.AsNoTracking()
            .AnyAsync(c => c.Id == request.CustomerId, ct);
        if (!customerExists)
            return WriteValidationResult.Fail("Customer was not found.");

        return await BuildLinesAndChargeAsync(
            request.JobType,
            request.CustomServiceChargeLkr,
            request.Lines,
            ct);
    }

    private async Task<Guid?> ResolveVehicleCustomerIdAsync(Guid? vehicleId, CancellationToken ct)
    {
        if (vehicleId is not Guid id) return null;

        return await db.Vehicles.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => (Guid?)v.CustomerId)
            .FirstOrDefaultAsync(ct);
    }

    private async Task<WriteValidationResult> BuildLinesAndChargeAsync(
        JobType? jobType,
        decimal? customServiceChargeLkr,
        IReadOnlyList<QuotationLineWriteRequest> lineRequests,
        CancellationToken ct)
    {
        foreach (var lineRequest in lineRequests)
        {
            var lineError = QuotationLineWriteValidator.Validate(lineRequest);
            if (lineError is not null)
                return WriteValidationResult.Fail(lineError);
        }

        var lines = new List<QuotationLine>();
        var sortOrder = 0;
        foreach (var lineRequest in lineRequests)
        {
            var built = await BuildLineEntityAsync(lineRequest, sortOrder++, ct);
            if (built.Error is not null)
                return WriteValidationResult.Fail(built.Error);
            lines.Add(built.Line!);
        }

        var serviceCharge = await ResolveServiceChargeLkrAsync(jobType, customServiceChargeLkr, ct);

        return WriteValidationResult.Success(serviceCharge, lines);
    }

    private async Task<decimal> ResolveServiceChargeLkrAsync(
        JobType? jobType,
        decimal? customServiceChargeLkr,
        CancellationToken ct)
    {
        if (jobType is null)
            return 0m;

        var tempJob = new ServiceJob
        {
            JobType = jobType.Value,
            CustomServiceChargeLkr = jobType == JobType.Other ? customServiceChargeLkr : null,
        };
        var configured = await JobTypeServicePriceLookup.GetConfiguredChargeAsync(db, jobType.Value, ct);
        return JobServiceChargeResolver.EffectiveCharge(tempJob, configured);
    }

    private async Task<(QuotationLine? Line, string? Error)> BuildLineEntityAsync(
        QuotationLineWriteRequest request,
        int sortOrder,
        CancellationToken ct)
    {
        InventoryItem? inventoryItem = null;
        if (request.Source == PurchaseSource.Inventory)
        {
            inventoryItem = await db.InventoryItems.AsNoTracking()
                .FirstOrDefaultAsync(i => i.Id == request.InventoryItemId!.Value && i.IsActive, ct);
            if (inventoryItem is null)
                return (null, "That inventory part was not found or is inactive.");
        }

        var description = request.Description.Trim();
        if (string.IsNullOrEmpty(description) && inventoryItem is not null)
            description = inventoryItem.Name;
        if (string.IsNullOrEmpty(description))
            return (null, "Item description is required.");

        var unitPrice = request.UnitPrice;
        if (unitPrice == 0 && inventoryItem is not null)
            unitPrice = inventoryItem.UnitPrice;

        return (new QuotationLine
        {
            Id = Guid.NewGuid(),
            Source = request.Source,
            InventoryItemId = request.Source == PurchaseSource.Inventory ? request.InventoryItemId : null,
            Description = description,
            Quantity = request.Quantity,
            UnitPrice = unitPrice,
            VendorName = request.Source == PurchaseSource.ExternalVendor
                ? request.VendorName?.Trim()
                : null,
            SortOrder = sortOrder,
        }, null);
    }

    private static QuotationAdminListItemResponse ToListItem(Quotation q) =>
        new(
            q.Id,
            q.QuotationNumber,
            q.Customer.FullName,
            q.Vehicle?.PlateNumber,
            q.JobType,
            JobTypeDisplay.QuotationLabel(q.JobType, q.JobTypeOtherDescription),
            TotalLkr(q),
            q.CreatedAtUtc);

    private static QuotationAdminDetailResponse ToDetail(Quotation q) =>
        new(
            q.Id,
            q.QuotationNumber,
            q.CustomerId,
            q.Customer.FullName,
            q.Customer.Phone,
            q.VehicleId,
            q.Vehicle?.PlateNumber,
            q.JobType,
            q.JobTypeOtherDescription,
            JobTypeDisplay.QuotationLabel(q.JobType, q.JobTypeOtherDescription),
            q.CustomServiceChargeLkr,
            q.ServiceChargeLkr,
            q.Notes,
            TotalLkr(q),
            q.CreatedAtUtc,
            q.UpdatedAtUtc,
            q.CreatedByUser.DisplayName,
            q.Lines
                .OrderBy(l => l.SortOrder)
                .Select(l => new QuotationLineResponse(
                    l.Id,
                    l.Source,
                    l.InventoryItemId,
                    l.InventoryItem?.PartNumber,
                    l.Description,
                    l.Quantity,
                    l.UnitPrice,
                    l.VendorName,
                    l.SortOrder))
                .ToList());

    private static decimal TotalLkr(Quotation q) =>
        q.ServiceChargeLkr + q.Lines.Sum(l => l.Quantity * l.UnitPrice);

    private static string? TrimOrNull(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private sealed record WriteValidationResult(
        string? Error,
        decimal ServiceChargeLkr,
        IReadOnlyList<QuotationLine>? Lines)
    {
        public static WriteValidationResult Fail(string error) => new(error, 0m, null);
        public static WriteValidationResult Success(decimal charge, IReadOnlyList<QuotationLine> lines) =>
            new(null, charge, lines);
    }
}
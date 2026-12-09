using System.Security.Claims;
using AutoPro.Application.Appointments;
using AutoPro.Application.Contracts.Appointments;
using AutoPro.Application.Contracts.Common;
using AutoPro.Domain.Entities;
using AutoPro.Domain.Enums;
using AutoPro.Domain.Services;
using AutoPro.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AutoPro.Api.Controllers;

[ApiController]
[Authorize(Roles = "AdministrativeOfficer")]
[Route("api/v1/admin/appointments")]
public class AdminAppointmentsController(AutoProDbContext db) : ControllerBase
{
    private Guid CurrentUserId =>
        Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<ActionResult<PagedResult<AppointmentAdminListItemResponse>>> List(
        [FromQuery] string? q,
        [FromQuery] AppointmentStatus? status,
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] bool? upcoming,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Appointments.AsNoTracking()
            .Include(x => x.Customer)
            .Include(x => x.Vehicle)
            .AsQueryable();

        query = ApplyListFilters(query, q, status, from, to, upcoming);
        var ascending = ShouldSortAscending(upcoming, from, to, status);

        var totalCount = await query.CountAsync(ct);
        query = ascending
            ? query.OrderBy(x => x.ScheduledStartUtc).ThenBy(x => x.Id)
            : query.OrderByDescending(x => x.ScheduledStartUtc).ThenByDescending(x => x.Id);

        var rows = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = rows.Select(ToListItem).ToList();
        return Ok(new PagedResult<AppointmentAdminListItemResponse>(items, page, pageSize, totalCount));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<AppointmentAdminDetailResponse>> GetById(Guid id, CancellationToken ct)
    {
        var appointment = await LoadDetailQuery().FirstOrDefaultAsync(a => a.Id == id, ct);
        if (appointment is null)
            return NotFound(new { message = "Appointment not found." });

        return Ok(ToDetail(appointment));
    }

    [HttpPost]
    public async Task<ActionResult<AppointmentAdminDetailResponse>> Create(
        [FromBody] CreateAppointmentRequest request,
        CancellationToken ct)
    {
        var validation = await ValidateWriteAsync(request, existingStatus: null, ct);
        if (validation is not null)
            return BadRequest(new { message = validation });

        var appointment = MapNewEntity(request);
        db.Appointments.Add(appointment);
        await db.SaveChangesAsync(ct);

        var created = await LoadDetailQuery().FirstAsync(a => a.Id == appointment.Id, ct);
        return CreatedAtAction(nameof(GetById), new { id = appointment.Id }, ToDetail(created));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<AppointmentAdminDetailResponse>> Update(
        Guid id,
        [FromBody] UpdateAppointmentRequest request,
        CancellationToken ct)
    {
        var appointment = await db.Appointments.FirstOrDefaultAsync(a => a.Id == id, ct);
        if (appointment is null)
            return NotFound(new { message = "Appointment not found." });

        var validation = await ValidateWriteAsync(request, appointment.Status, ct);
        if (validation is not null)
            return BadRequest(new { message = validation });

        ApplyWriteRequest(appointment, request);
        appointment.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        var updated = await LoadDetailQuery().FirstAsync(a => a.Id == id, ct);
        return Ok(ToDetail(updated));
    }

    [HttpPost("{id:guid}/cancel")]
    public async Task<ActionResult<AppointmentAdminDetailResponse>> Cancel(Guid id, CancellationToken ct)
    {
        var appointment = await db.Appointments.FirstOrDefaultAsync(a => a.Id == id, ct);
        if (appointment is null)
            return NotFound(new { message = "Appointment not found." });

        var cancelError = AppointmentWriteValidator.ValidateCancel(appointment.Status);
        if (cancelError is not null)
            return BadRequest(new { message = cancelError });

        appointment.Status = AppointmentStatus.Cancelled;
        appointment.CancelledAtUtc = DateTime.UtcNow;
        appointment.CancelledByUserId = CurrentUserId;
        appointment.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        var cancelled = await LoadDetailQuery().FirstAsync(a => a.Id == id, ct);
        return Ok(ToDetail(cancelled));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var deleted = await db.Appointments.Where(a => a.Id == id).ExecuteDeleteAsync(ct);
        if (deleted == 0)
            return NotFound(new { message = "Appointment not found." });

        return NoContent();
    }

    private IQueryable<Appointment> LoadDetailQuery() =>
        db.Appointments.AsNoTracking()
            .Include(a => a.Customer)
            .Include(a => a.Vehicle)
            .Include(a => a.CreatedByUser)
            .Include(a => a.CancelledByUser);

    private static IQueryable<Appointment> ApplyListFilters(
        IQueryable<Appointment> query,
        string? q,
        AppointmentStatus? status,
        DateTime? from,
        DateTime? to,
        bool? upcoming)
    {
        if (status is AppointmentStatus s)
            query = query.Where(x => x.Status == s);

        if (upcoming == true)
        {
            var now = DateTime.UtcNow;
            query = query.Where(x =>
                x.Status == AppointmentStatus.Scheduled &&
                x.ScheduledStartUtc >= now);
        }

        if (from is DateTime fromUtc)
            query = query.Where(x => x.ScheduledStartUtc >= fromUtc);

        if (to is DateTime toUtc)
            query = query.Where(x => x.ScheduledStartUtc < toUtc);

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(x =>
                EF.Functions.ILike(x.Customer.FullName, $"%{term}%") ||
                EF.Functions.ILike(x.Customer.Phone, $"%{term}%") ||
                (x.Vehicle != null && EF.Functions.ILike(x.Vehicle.PlateNumber, $"%{term}%")) ||
                (x.Notes != null && EF.Functions.ILike(x.Notes, $"%{term}%")));
        }

        return query;
    }

    private static bool ShouldSortAscending(
        bool? upcoming,
        DateTime? from,
        DateTime? to,
        AppointmentStatus? status)
    {
        if (upcoming == true)
            return true;

        if (from is not null || to is not null)
            return true;

        if (status == AppointmentStatus.Scheduled)
            return true;

        return false;
    }

    private async Task<string?> ValidateWriteAsync(
        CreateAppointmentRequest request,
        AppointmentStatus? existingStatus,
        CancellationToken ct)
    {
        var vehicleCustomerId = await ResolveVehicleCustomerIdAsync(request.VehicleId, ct);
        if (request.VehicleId is Guid && vehicleCustomerId is null)
            return "The selected vehicle was not found.";

        var validatorError = AppointmentWriteValidator.Validate(ToWriteInput(
            request,
            vehicleCustomerId,
            existingStatus));
        if (validatorError is not null)
            return validatorError;

        return await EnsureCustomerExistsAsync(request.CustomerId, ct);
    }

    private async Task<string?> ValidateWriteAsync(
        UpdateAppointmentRequest request,
        AppointmentStatus existingStatus,
        CancellationToken ct)
    {
        var vehicleCustomerId = await ResolveVehicleCustomerIdAsync(request.VehicleId, ct);
        if (request.VehicleId is Guid && vehicleCustomerId is null)
            return "The selected vehicle was not found.";

        var validatorError = AppointmentWriteValidator.Validate(ToWriteInput(
            request,
            vehicleCustomerId,
            existingStatus));
        if (validatorError is not null)
            return validatorError;

        return await EnsureCustomerExistsAsync(request.CustomerId, ct);
    }

    private async Task<Guid?> ResolveVehicleCustomerIdAsync(Guid? vehicleId, CancellationToken ct)
    {
        if (vehicleId is not Guid id)
            return null;

        return await db.Vehicles.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => (Guid?)v.CustomerId)
            .FirstOrDefaultAsync(ct);
    }

    private async Task<string?> EnsureCustomerExistsAsync(Guid customerId, CancellationToken ct)
    {
        var exists = await db.Customers.AsNoTracking().AnyAsync(c => c.Id == customerId, ct);
        return exists ? null : "Customer was not found.";
    }

    private Appointment MapNewEntity(CreateAppointmentRequest request) =>
        new()
        {
            Id = Guid.NewGuid(),
            CustomerId = request.CustomerId,
            VehicleId = request.VehicleId,
            JobType = request.JobType,
            JobTypeOtherDescription = AppointmentJobTypeFields.OtherDescription(
                request.JobType,
                request.JobTypeOtherDescription),
            CustomServiceChargeLkr = AppointmentJobTypeFields.CustomServiceCharge(
                request.JobType,
                request.CustomServiceChargeLkr),
            Notes = TrimOrNull(request.Notes),
            ScheduledStartUtc = request.ScheduledStartUtc,
            ScheduledEndUtc = request.ScheduledEndUtc,
            Status = AppointmentStatus.Scheduled,
            CreatedByUserId = CurrentUserId,
            CreatedAtUtc = DateTime.UtcNow,
        };

    private void ApplyWriteRequest(Appointment appointment, UpdateAppointmentRequest request)
    {
        appointment.CustomerId = request.CustomerId;
        appointment.VehicleId = request.VehicleId;
        appointment.JobType = request.JobType;
        appointment.JobTypeOtherDescription = AppointmentJobTypeFields.OtherDescription(
            request.JobType,
            request.JobTypeOtherDescription);
        appointment.CustomServiceChargeLkr = AppointmentJobTypeFields.CustomServiceCharge(
            request.JobType,
            request.CustomServiceChargeLkr);
        appointment.Notes = TrimOrNull(request.Notes);
        appointment.ScheduledStartUtc = request.ScheduledStartUtc;
        appointment.ScheduledEndUtc = request.ScheduledEndUtc;
    }

    private static AppointmentWriteInput ToWriteInput(
        CreateAppointmentRequest request,
        Guid? vehicleCustomerId,
        AppointmentStatus? existingStatus) =>
        new(
            request.CustomerId,
            request.VehicleId,
            vehicleCustomerId,
            request.JobType,
            request.JobTypeOtherDescription,
            request.CustomServiceChargeLkr,
            request.Notes,
            request.ScheduledStartUtc,
            request.ScheduledEndUtc,
            existingStatus);

    private static AppointmentWriteInput ToWriteInput(
        UpdateAppointmentRequest request,
        Guid? vehicleCustomerId,
        AppointmentStatus? existingStatus) =>
        new(
            request.CustomerId,
            request.VehicleId,
            vehicleCustomerId,
            request.JobType,
            request.JobTypeOtherDescription,
            request.CustomServiceChargeLkr,
            request.Notes,
            request.ScheduledStartUtc,
            request.ScheduledEndUtc,
            existingStatus);

    private static AppointmentAdminListItemResponse ToListItem(Appointment a) =>
        new(
            a.Id,
            a.ScheduledStartUtc,
            a.ScheduledEndUtc,
            a.Status,
            a.Customer.FullName,
            a.Customer.Phone,
            a.Vehicle?.PlateNumber,
            a.JobType,
            JobTypeDisplay.QuotationLabel(a.JobType, a.JobTypeOtherDescription),
            a.Notes);

    private static AppointmentAdminDetailResponse ToDetail(Appointment a) =>
        new(
            a.Id,
            a.CustomerId,
            a.Customer.FullName,
            a.Customer.Phone,
            a.VehicleId,
            a.Vehicle?.PlateNumber,
            a.JobType,
            a.JobTypeOtherDescription,
            JobTypeDisplay.QuotationLabel(a.JobType, a.JobTypeOtherDescription),
            a.CustomServiceChargeLkr,
            a.Notes,
            a.ScheduledStartUtc,
            a.ScheduledEndUtc,
            a.Status,
            a.CreatedAtUtc,
            a.UpdatedAtUtc,
            a.CreatedByUser.DisplayName,
            a.CancelledAtUtc,
            a.CancelledByUser?.DisplayName);

    private static string? TrimOrNull(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
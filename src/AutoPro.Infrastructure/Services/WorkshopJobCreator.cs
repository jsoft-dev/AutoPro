using AutoPro.Application.Contracts.Jobs;
using AutoPro.Application.Jobs;
using AutoPro.Domain.Entities;
using AutoPro.Domain.Enums;
using AutoPro.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AutoPro.Infrastructure.Services;

public sealed class WorkshopJobCreator(
    AutoProDbContext db,
    JobNumberGenerator jobNumbers) : IWorkshopJobCreator
{
    public async Task<WorkshopJobCreateResult> CreateAsync(
        TakeJobRequest request,
        Guid createdByUserId,
        CancellationToken ct = default)
    {
        var vehicle = await db.Vehicles
            .Include(v => v.Customer)
            .FirstOrDefaultAsync(v => v.Id == request.VehicleId, ct);

        if (vehicle is null)
            return WorkshopJobCreateResult.NotFound();

        var lastOdometer = await VehicleOdometerLookup.GetLastRecordedAsync(
            db,
            vehicle.Id,
            excludeJobId: null,
            ct);

        var validationError = WorkshopJobCreateValidator.Validate(request, lastOdometer);
        if (validationError is not null)
            return WorkshopJobCreateResult.Validation(validationError);

        var job = await PersistNewJobAsync(request, vehicle, createdByUserId, ct);
        job.Vehicle = vehicle;
        return WorkshopJobCreateResult.Success(job);
    }

    private async Task<ServiceJob> PersistNewJobAsync(
        TakeJobRequest request,
        Vehicle vehicle,
        Guid createdByUserId,
        CancellationToken ct)
    {
        var job = new ServiceJob
        {
            Id = Guid.NewGuid(),
            JobNumber = await jobNumbers.NextAsync(ct),
            VehicleId = vehicle.Id,
            CreatedByUserId = createdByUserId,
            JobType = request.JobType,
            JobTypeOtherDescription = request.JobType == JobType.Other
                ? request.JobTypeOtherDescription!.Trim()
                : null,
            CustomServiceChargeLkr = request.JobType == JobType.Other
                ? request.CustomServiceChargeLkr
                : null,
            OdometerReading = request.OdometerReading,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            Status = JobStatus.OnGoing,
            CreatedAtUtc = DateTime.UtcNow
        };

        job.StatusHistory.Add(new JobStatusHistory
        {
            Id = Guid.NewGuid(),
            ServiceJobId = job.Id,
            FromStatus = JobStatus.OnGoing,
            ToStatus = JobStatus.OnGoing,
            ChangedByUserId = createdByUserId,
            ChangedAtUtc = DateTime.UtcNow,
            Note = "Job taken at front desk."
        });

        var invoice = new JobInvoice
        {
            Id = Guid.NewGuid(),
            ServiceJobId = job.Id,
            ServiceJob = job,
            FinalizedAtUtc = job.CreatedAtUtc,
        };
        job.Invoice = invoice;

        db.ServiceJobs.Add(job);
        db.JobInvoices.Add(invoice);
        await db.SaveChangesAsync(ct);
        return job;
    }
}
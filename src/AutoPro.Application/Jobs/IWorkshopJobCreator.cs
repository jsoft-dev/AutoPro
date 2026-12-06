using AutoPro.Application.Contracts.Jobs;
using AutoPro.Domain.Entities;

namespace AutoPro.Application.Jobs;

public interface IWorkshopJobCreator
{
    Task<WorkshopJobCreateResult> CreateAsync(
        TakeJobRequest request,
        Guid createdByUserId,
        CancellationToken ct = default);
}

public sealed class WorkshopJobCreateResult
{
    public ServiceJob? Job { get; private init; }
    public string? ErrorMessage { get; private init; }
    public bool VehicleNotFound { get; private init; }

    public static WorkshopJobCreateResult Success(ServiceJob job) =>
        new() { Job = job };

    public static WorkshopJobCreateResult Validation(string message) =>
        new() { ErrorMessage = message };

    public static WorkshopJobCreateResult NotFound() =>
        new() { VehicleNotFound = true, ErrorMessage = "Vehicle not found." };
}
using AutoPro.Application.Contracts.Jobs;
using AutoPro.Domain.Services;

namespace AutoPro.Application.Jobs;

public static class WorkshopJobCreateValidator
{
    public static string? Validate(TakeJobRequest request, int? lastRecordedOdometerKm)
    {
        var otherError = JobOtherTypeRules.Validate(
            request.JobType,
            request.JobTypeOtherDescription,
            request.CustomServiceChargeLkr);
        if (otherError is not null)
            return otherError;

        return VehicleOdometerRules.ValidateNewReading(request.OdometerReading, lastRecordedOdometerKm);
    }
}
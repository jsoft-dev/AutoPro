using AutoPro.Application.Contracts.Jobs;
using AutoPro.Application.Jobs;
using AutoPro.Domain.Enums;

namespace AutoPro.Application.Tests;

public class WorkshopJobCreateValidatorTests
{
    [Fact]
    public void When_other_type_without_description_then_validation_fails()
    {
        var request = new TakeJobRequest(
            Guid.NewGuid(),
            JobType.Other,
            null,
            500m,
            null,
            null);

        var error = WorkshopJobCreateValidator.Validate(request, lastRecordedOdometerKm: null);

        Assert.Equal("Describe the job type when Other is selected.", error);
    }

    [Fact]
    public void When_odometer_is_below_last_recorded_then_validation_fails()
    {
        var request = new TakeJobRequest(
            Guid.NewGuid(),
            JobType.Wash,
            null,
            null,
            40_000,
            null);

        var error = WorkshopJobCreateValidator.Validate(request, lastRecordedOdometerKm: 50_000);

        Assert.Contains("50,000", error!, StringComparison.Ordinal);
        Assert.Contains("cannot be less than", error!, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void When_wash_job_with_valid_odometer_then_validation_succeeds()
    {
        var request = new TakeJobRequest(
            Guid.NewGuid(),
            JobType.Wash,
            null,
            null,
            55_000,
            "Notes");

        var error = WorkshopJobCreateValidator.Validate(request, lastRecordedOdometerKm: 50_000);

        Assert.Null(error);
    }
}
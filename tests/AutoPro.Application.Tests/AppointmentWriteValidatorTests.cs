using AutoPro.Application.Appointments;
using AutoPro.Domain.Enums;

namespace AutoPro.Application.Tests;

public class AppointmentWriteValidatorTests
{
    private static AppointmentWriteInput ValidInput(
        JobType? jobType = JobType.Wash,
        string? notes = null,
        DateTime? start = null) =>
        new(
            CustomerId: Guid.NewGuid(),
            VehicleId: null,
            VehicleCustomerId: null,
            JobType: jobType,
            JobTypeOtherDescription: null,
            CustomServiceChargeLkr: null,
            Notes: notes,
            ScheduledStartUtc: start ?? DateTime.UtcNow.AddDays(1),
            ScheduledEndUtc: null,
            ExistingStatus: null);

    [Fact]
    public void When_customer_id_empty_then_validation_fails()
    {
        var input = ValidInput() with { CustomerId = Guid.Empty };

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Equal("Select a customer for this appointment.", error);
    }

    [Fact]
    public void When_vehicle_belongs_to_different_customer_then_validation_fails()
    {
        var customerId = Guid.NewGuid();
        var input = ValidInput() with
        {
            CustomerId = customerId,
            VehicleId = Guid.NewGuid(),
            VehicleCustomerId = Guid.NewGuid(),
        };

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Equal("The selected vehicle does not belong to this customer.", error);
    }

    [Fact]
    public void When_store_sale_job_type_then_validation_fails()
    {
        var input = ValidInput(jobType: JobType.StoreSale);

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Equal("Store sales cannot be scheduled as workshop appointments.", error);
    }

    [Fact]
    public void When_no_job_type_and_no_notes_then_validation_succeeds()
    {
        var input = ValidInput(jobType: null, notes: null);

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Null(error);
    }

    [Fact]
    public void When_notes_only_with_valid_customer_then_validation_succeeds()
    {
        var input = ValidInput(jobType: null, notes: "Customer will drop off keys.");

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Null(error);
    }

    [Fact]
    public void When_other_type_without_description_then_validation_fails()
    {
        var input = ValidInput(jobType: JobType.Other, notes: null) with
        {
            CustomServiceChargeLkr = 100m,
        };

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Equal("Describe the job type when Other is selected.", error);
    }

    [Fact]
    public void When_end_before_start_then_validation_fails()
    {
        var start = DateTime.UtcNow.AddDays(1);
        var input = ValidInput() with
        {
            ScheduledStartUtc = start,
            ScheduledEndUtc = start.AddMinutes(-1),
        };

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Equal("End time must be after the start time.", error);
    }

    [Fact]
    public void When_cancelled_status_on_update_then_validation_fails()
    {
        var input = ValidInput() with { ExistingStatus = AppointmentStatus.Cancelled };

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Equal("Cancelled appointments cannot be changed.", error);
    }

    [Fact]
    public void When_wash_job_with_valid_customer_and_start_then_validation_succeeds()
    {
        var input = ValidInput(jobType: JobType.Wash);

        var error = AppointmentWriteValidator.Validate(input);

        Assert.Null(error);
    }
}
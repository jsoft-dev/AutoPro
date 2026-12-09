using AutoPro.Domain.Enums;

namespace AutoPro.Application.Appointments;

public static class AppointmentWriteValidator
{
    public static string? Validate(AppointmentWriteInput input)
    {
        if (input.ExistingStatus == AppointmentStatus.Cancelled)
            return "Cancelled appointments cannot be changed.";

        var customerError = AppointmentCustomerVehicleValidator.Validate(
            input.CustomerId,
            input.VehicleId,
            input.VehicleCustomerId);
        if (customerError is not null)
            return customerError;

        var jobTypeError = AppointmentJobTypeNotesValidator.Validate(
            input.JobType,
            input.JobTypeOtherDescription,
            input.CustomServiceChargeLkr);
        if (jobTypeError is not null)
            return jobTypeError;

        return AppointmentScheduleValidator.Validate(input.ScheduledStartUtc, input.ScheduledEndUtc);
    }

    public static string? ValidateCancel(AppointmentStatus status) =>
        status == AppointmentStatus.Cancelled
            ? "This appointment is already cancelled."
            : null;
}
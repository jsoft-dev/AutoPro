using AutoPro.Domain.Enums;
using AutoPro.Domain.Services;

namespace AutoPro.Application.Appointments;

internal static class AppointmentJobTypeNotesValidator
{
    public static string? Validate(JobType? jobType, string? otherDescription, decimal? customServiceChargeLkr)
    {
        if (jobType is null)
        {
            if (!string.IsNullOrWhiteSpace(otherDescription) || customServiceChargeLkr is not null)
                return "Do not send a job description or charge when no service is selected.";

            return null;
        }

        if (jobType == JobType.StoreSale)
            return "Store sales cannot be scheduled as workshop appointments.";

        return JobOtherTypeRules.Validate(jobType.Value, otherDescription, customServiceChargeLkr);
    }
}
namespace AutoPro.Application.Appointments;

internal static class AppointmentScheduleValidator
{
    public static string? Validate(DateTime scheduledStartUtc, DateTime? scheduledEndUtc)
    {
        if (scheduledStartUtc == default)
            return "Enter the appointment date and time.";

        if (scheduledEndUtc is DateTime end && end <= scheduledStartUtc)
            return "End time must be after the start time.";

        return null;
    }
}
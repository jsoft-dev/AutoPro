namespace AutoPro.Application.BusinessSettings;

public static class OrganizationWorkshopHoursValidator
{
    private static readonly TimeSpan MinimumWindow = TimeSpan.FromMinutes(15);

    public static string? Validate(TimeOnly start, TimeOnly end)
    {
        if (start >= end)
            return "Workshop closing time must be after opening time.";

        var window = end.ToTimeSpan() - start.ToTimeSpan();
        if (window < MinimumWindow)
            return "Workshop hours must allow at least one 15-minute appointment slot.";

        return null;
    }
}
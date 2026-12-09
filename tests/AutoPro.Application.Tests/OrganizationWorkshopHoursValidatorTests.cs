using AutoPro.Application.BusinessSettings;

namespace AutoPro.Application.Tests;

public class OrganizationWorkshopHoursValidatorTests
{
    [Fact]
    public void When_workshop_end_equals_start_then_validation_fails()
    {
        var error = OrganizationWorkshopHoursValidator.Validate(new TimeOnly(8, 0), new TimeOnly(8, 0));

        Assert.Equal("Workshop closing time must be after opening time.", error);
    }

    [Fact]
    public void When_workshop_window_less_than_fifteen_minutes_then_validation_fails()
    {
        var error = OrganizationWorkshopHoursValidator.Validate(new TimeOnly(8, 0), new TimeOnly(8, 10));

        Assert.Equal("Workshop hours must allow at least one 15-minute appointment slot.", error);
    }

    [Fact]
    public void When_workshop_hours_valid_then_validation_succeeds()
    {
        var error = OrganizationWorkshopHoursValidator.Validate(new TimeOnly(8, 0), new TimeOnly(18, 0));

        Assert.Null(error);
    }

    [Fact]
    public void When_workshop_window_exactly_fifteen_minutes_then_validation_succeeds()
    {
        var error = OrganizationWorkshopHoursValidator.Validate(new TimeOnly(8, 0), new TimeOnly(8, 15));

        Assert.Null(error);
    }

    [Fact]
    public void When_workshop_end_before_start_then_validation_fails()
    {
        var error = OrganizationWorkshopHoursValidator.Validate(new TimeOnly(18, 0), new TimeOnly(8, 0));

        Assert.Equal("Workshop closing time must be after opening time.", error);
    }
}
using AutoPro.Domain.Enums;

namespace AutoPro.Application.Appointments;

public static class AppointmentJobTypeFields
{
    public static string? OtherDescription(JobType? jobType, string? raw) =>
        jobType == JobType.Other ? raw!.Trim() : null;

    public static decimal? CustomServiceCharge(JobType? jobType, decimal? charge) =>
        jobType == JobType.Other ? charge : null;
}
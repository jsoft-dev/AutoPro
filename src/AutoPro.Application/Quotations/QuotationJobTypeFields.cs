using AutoPro.Domain.Enums;

namespace AutoPro.Application.Quotations;

public static class QuotationJobTypeFields
{
    public static string? OtherDescription(JobType? jobType, string? raw) =>
        jobType == JobType.Other ? raw!.Trim() : null;

    public static decimal? CustomServiceCharge(JobType? jobType, decimal? charge) =>
        jobType == JobType.Other ? charge : null;
}
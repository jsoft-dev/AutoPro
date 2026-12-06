using AutoPro.Domain.Enums;
using AutoPro.Domain.Services;

namespace AutoPro.Application.Quotations;

public static class QuotationHeaderValidator
{
    public static string? Validate(
        Guid customerId,
        Guid? vehicleId,
        Guid? vehicleCustomerId,
        JobType jobType,
        string? otherDescription,
        decimal? customServiceChargeLkr)
    {
        if (jobType == JobType.StoreSale)
            return "Store sales cannot be quoted as workshop jobs.";

        if (customerId == Guid.Empty)
            return "Select a customer for this quotation.";

        if (vehicleId is Guid vid)
        {
            if (vehicleCustomerId is null)
                return "The selected vehicle was not found.";

            if (vehicleCustomerId.Value != customerId)
                return "The selected vehicle does not belong to this customer.";
        }

        return JobOtherTypeRules.Validate(jobType, otherDescription, customServiceChargeLkr);
    }
}
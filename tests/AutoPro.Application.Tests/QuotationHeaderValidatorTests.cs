using AutoPro.Application.Quotations;
using AutoPro.Domain.Enums;

namespace AutoPro.Application.Tests;

public class QuotationHeaderValidatorTests
{
    [Fact]
    public void When_store_sale_job_type_then_validation_fails()
    {
        var error = QuotationHeaderValidator.Validate(
            customerId: Guid.NewGuid(),
            vehicleId: null,
            vehicleCustomerId: null,
            JobType.StoreSale,
            otherDescription: null,
            customServiceChargeLkr: null);

        Assert.Equal("Store sales cannot be quoted as workshop jobs.", error);
    }

    [Fact]
    public void When_customer_id_empty_then_validation_fails()
    {
        var error = QuotationHeaderValidator.Validate(
            customerId: Guid.Empty,
            vehicleId: null,
            vehicleCustomerId: null,
            JobType.Wash,
            otherDescription: null,
            customServiceChargeLkr: null);

        Assert.Equal("Select a customer for this quotation.", error);
    }

    [Fact]
    public void When_vehicle_belongs_to_different_customer_then_validation_fails()
    {
        var customerId = Guid.NewGuid();
        var otherCustomer = Guid.NewGuid();

        var error = QuotationHeaderValidator.Validate(
            customerId,
            vehicleId: Guid.NewGuid(),
            vehicleCustomerId: otherCustomer,
            JobType.Wash,
            otherDescription: null,
            customServiceChargeLkr: null);

        Assert.Equal("The selected vehicle does not belong to this customer.", error);
    }

    [Fact]
    public void When_other_type_without_description_then_validation_fails()
    {
        var error = QuotationHeaderValidator.Validate(
            customerId: Guid.NewGuid(),
            vehicleId: null,
            vehicleCustomerId: null,
            JobType.Other,
            otherDescription: null,
            customServiceChargeLkr: 100m);

        Assert.Equal("Describe the job type when Other is selected.", error);
    }

    [Fact]
    public void When_wash_job_with_valid_customer_then_validation_succeeds()
    {
        var error = QuotationHeaderValidator.Validate(
            customerId: Guid.NewGuid(),
            vehicleId: null,
            vehicleCustomerId: null,
            JobType.Wash,
            otherDescription: null,
            customServiceChargeLkr: null);

        Assert.Null(error);
    }

    [Fact]
    public void When_job_type_omitted_with_valid_customer_then_validation_succeeds()
    {
        var error = QuotationHeaderValidator.Validate(
            customerId: Guid.NewGuid(),
            vehicleId: null,
            vehicleCustomerId: null,
            jobType: null,
            otherDescription: null,
            customServiceChargeLkr: null);

        Assert.Null(error);
    }

    [Fact]
    public void When_job_type_omitted_but_other_fields_sent_then_validation_fails()
    {
        var error = QuotationHeaderValidator.Validate(
            customerId: Guid.NewGuid(),
            vehicleId: null,
            vehicleCustomerId: null,
            jobType: null,
            otherDescription: "Custom",
            customServiceChargeLkr: 100m);

        Assert.Equal("Do not send a job description or charge when no service is selected.", error);
    }
}
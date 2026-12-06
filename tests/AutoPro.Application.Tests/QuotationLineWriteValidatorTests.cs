using AutoPro.Application.Contracts.Quotations;
using AutoPro.Application.Quotations;
using AutoPro.Domain.Enums;

namespace AutoPro.Application.Tests;

public class QuotationLineWriteValidatorTests
{
    [Fact]
    public void When_quantity_is_zero_then_validation_fails()
    {
        var line = new QuotationLineWriteRequest(
            PurchaseSource.Inventory,
            Guid.NewGuid(),
            "Brake pads",
            0m,
            500m,
            null);

        var error = QuotationLineWriteValidator.Validate(line);

        Assert.Equal("Quantity must be greater than zero.", error);
    }

    [Fact]
    public void When_inventory_line_without_item_id_then_validation_fails()
    {
        var line = new QuotationLineWriteRequest(
            PurchaseSource.Inventory,
            null,
            "Brake pads",
            1m,
            500m,
            null);

        var error = QuotationLineWriteValidator.Validate(line);

        Assert.Equal("Select a part from shop inventory.", error);
    }

    [Fact]
    public void When_external_line_without_vendor_then_validation_fails()
    {
        var line = new QuotationLineWriteRequest(
            PurchaseSource.ExternalVendor,
            null,
            "Special order",
            1m,
            500m,
            null);

        var error = QuotationLineWriteValidator.Validate(line);

        Assert.Equal("Vendor name is required for external vendor items.", error);
    }

    [Fact]
    public void When_inventory_line_is_valid_then_validation_succeeds()
    {
        var line = new QuotationLineWriteRequest(
            PurchaseSource.Inventory,
            Guid.NewGuid(),
            "Brake pads",
            2m,
            500m,
            null);

        var error = QuotationLineWriteValidator.Validate(line);

        Assert.Null(error);
    }
}
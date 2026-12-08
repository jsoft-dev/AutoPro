using AutoPro.Application.Contracts.Quotations;
using AutoPro.Domain.Enums;

namespace AutoPro.Application.Quotations;

public static class QuotationLineWriteValidator
{
    public static string? Validate(QuotationLineWriteRequest line)
    {
        if (line.Quantity <= 0)
            return "Quantity must be greater than zero.";

        if (line.UnitPrice < 0)
            return "Unit price cannot be negative.";

        if (line.Source == PurchaseSource.ExternalVendor && string.IsNullOrWhiteSpace(line.VendorName))
            return "Vendor name is required for external vendor items.";

        if (line.Source == PurchaseSource.Inventory)
        {
            if (line.InventoryItemId is null)
                return "Select a part from shop inventory.";

            var description = line.Description.Trim();
            if (string.IsNullOrEmpty(description))
                return "Item description is required.";
        }
        else
        {
            if (string.IsNullOrWhiteSpace(line.Description))
                return "Item description is required.";
        }

        return null;
    }
}
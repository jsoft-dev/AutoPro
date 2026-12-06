namespace AutoPro.Domain.Entities;

public class QuotationLine
{
    public Guid Id { get; set; }
    public Guid QuotationId { get; set; }
    public Quotation Quotation { get; set; } = null!;

    public Enums.PurchaseSource Source { get; set; }
    public Guid? InventoryItemId { get; set; }
    public InventoryItem? InventoryItem { get; set; }
    public string Description { get; set; } = string.Empty;
    public decimal Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public string? VendorName { get; set; }
    public int SortOrder { get; set; }
}
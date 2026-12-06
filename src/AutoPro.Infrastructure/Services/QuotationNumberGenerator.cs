using AutoPro.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AutoPro.Infrastructure.Services;

public class QuotationNumberGenerator(AutoProDbContext db)
{
    public async Task<string> NextAsync(CancellationToken ct)
    {
        var year = DateTime.UtcNow.Year;
        var prefix = $"QT-{year}-";
        var last = await db.Quotations
            .AsNoTracking()
            .Where(q => q.QuotationNumber.StartsWith(prefix))
            .OrderByDescending(q => q.QuotationNumber)
            .Select(q => q.QuotationNumber)
            .FirstOrDefaultAsync(ct);

        var seq = 1;
        if (last is not null && int.TryParse(last.AsSpan(prefix.Length), out var n))
            seq = n + 1;

        return $"{prefix}{seq:D5}";
    }
}
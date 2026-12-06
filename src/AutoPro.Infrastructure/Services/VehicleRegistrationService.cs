using AutoPro.Application.Contracts.Vehicles;
using AutoPro.Application.Vehicles;
using AutoPro.Domain.Entities;
using AutoPro.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AutoPro.Infrastructure.Services;

public sealed class VehicleRegistrationService(AutoProDbContext db) : IVehicleRegistrationService
{
    public const string QrPayloadPrefix = "autopro://v/";

    public async Task<VehicleRegistrationResult> CreateForCustomerAsync(
        Guid customerId,
        CreateVehicleRequest request,
        CancellationToken ct = default)
    {
        var exists = await db.Customers.AnyAsync(c => c.Id == customerId, ct);
        if (!exists)
            return VehicleRegistrationResult.CustomerMissing();

        if (!PlateNumber.TryNormalizeParts(
                request.PlatePrefix,
                request.PlateSuffix,
                out var platePrefix,
                out var plateSuffix,
                out var error))
            return VehicleRegistrationResult.Validation(error!);

        var plateNumber = PlateNumber.Format(platePrefix, plateSuffix);

        var duplicate = await db.Vehicles.AnyAsync(
            v => v.PlatePrefix == platePrefix && v.PlateSuffix == plateSuffix,
            ct);
        if (duplicate)
            return VehicleRegistrationResult.DuplicatePlate(plateNumber);

        var qrToken = Guid.NewGuid().ToString("N");
        var vehicle = new Vehicle
        {
            Id = Guid.NewGuid(),
            CustomerId = customerId,
            QrToken = qrToken,
            PlatePrefix = platePrefix,
            PlateSuffix = plateSuffix,
            PlateNumber = plateNumber,
            Vin = request.Vin?.Trim(),
            Make = request.Make?.Trim(),
            Model = request.Model?.Trim(),
            Year = request.Year,
            CreatedAtUtc = DateTime.UtcNow
        };

        db.Vehicles.Add(vehicle);
        await db.SaveChangesAsync(ct);

        return VehicleRegistrationResult.Success(vehicle, qrToken);
    }
}
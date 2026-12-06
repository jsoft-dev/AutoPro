using AutoPro.Application.Contracts.Vehicles;
using AutoPro.Domain.Entities;

namespace AutoPro.Application.Vehicles;

public interface IVehicleRegistrationService
{
    Task<VehicleRegistrationResult> CreateForCustomerAsync(
        Guid customerId,
        CreateVehicleRequest request,
        CancellationToken ct = default);
}

public sealed class VehicleRegistrationResult
{
    public Vehicle? Vehicle { get; private init; }
    public string? QrToken { get; private init; }
    public string? ErrorMessage { get; private init; }
    public bool CustomerNotFound { get; private init; }
    public bool PlateConflict { get; private init; }

    public static VehicleRegistrationResult Success(Vehicle vehicle, string qrToken) =>
        new() { Vehicle = vehicle, QrToken = qrToken };

    public static VehicleRegistrationResult Validation(string message) =>
        new() { ErrorMessage = message };

    public static VehicleRegistrationResult CustomerMissing() =>
        new() { CustomerNotFound = true, ErrorMessage = "Customer not found." };

    public static VehicleRegistrationResult DuplicatePlate(string plateNumber) =>
        new() { PlateConflict = true, ErrorMessage = $"Vehicle {plateNumber} is already registered." };
}
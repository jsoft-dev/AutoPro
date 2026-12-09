namespace AutoPro.Application.Appointments;

internal static class AppointmentCustomerVehicleValidator
{
    public static string? Validate(Guid customerId, Guid? vehicleId, Guid? vehicleCustomerId)
    {
        if (customerId == Guid.Empty)
            return "Select a customer for this appointment.";

        if (vehicleId is not Guid)
            return null;

        if (vehicleCustomerId is null)
            return "The selected vehicle was not found.";

        if (vehicleCustomerId.Value != customerId)
            return "The selected vehicle does not belong to this customer.";

        return null;
    }
}
using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AutoPro.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddWorkshopHoursToOrganizationSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<TimeOnly>(
                name: "WorkshopDayStartLocal",
                table: "OrganizationSettings",
                type: "time without time zone",
                nullable: false,
                defaultValue: new TimeOnly(8, 0, 0));

            migrationBuilder.AddColumn<TimeOnly>(
                name: "WorkshopDayEndLocal",
                table: "OrganizationSettings",
                type: "time without time zone",
                nullable: false,
                defaultValue: new TimeOnly(18, 0, 0));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "WorkshopDayEndLocal",
                table: "OrganizationSettings");

            migrationBuilder.DropColumn(
                name: "WorkshopDayStartLocal",
                table: "OrganizationSettings");
        }
    }
}

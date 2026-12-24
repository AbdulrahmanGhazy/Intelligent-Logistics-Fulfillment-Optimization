using Fleet.Api.Data;
using Fleet.Api.Services;

using Microsoft.EntityFrameworkCore;

namespace Fleet.Api.Extensions;

public static class ServiceCollectionExtensions
{
    private const string DefaultConnectionString =
        @"Server=(localdb)\MSSQLLocalDB;Database=FleetLoadingPlanner;Integrated Security=true;TrustServerCertificate=true";

    public static IServiceCollection AddFleetServices(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Fleet")
            ?? DefaultConnectionString;

        services.AddEndpointsApiExplorer();
        services.AddSwaggerGen();

        services.AddSingleton<IPlannerService, PlannerService>();

        services.AddDbContext<FleetDbContext>(options =>
            options.UseSqlServer(connectionString));

        return services;
    }
}

using Fleet.Api.Data;

namespace Fleet.Api.Data;

public static class DatabaseInitializer
{
    public static async Task InitializeDatabaseAsync(this WebApplication app)
    {
        using var scope = app.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<FleetDbContext>();

        await dbContext.Database.EnsureCreatedAsync();
    }
}

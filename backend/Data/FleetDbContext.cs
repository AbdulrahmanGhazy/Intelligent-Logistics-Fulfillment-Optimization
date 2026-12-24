using Fleet.Api.Domain;

using Microsoft.EntityFrameworkCore;

namespace Fleet.Api.Data;

public sealed class FleetDbContext(DbContextOptions<FleetDbContext> options) : DbContext(options)
{
    public DbSet<SavedRun> Runs => Set<SavedRun>();
}

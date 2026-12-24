using System.Text.Json;

using Fleet.Api.Contracts;

namespace Fleet.Api.Services;

public interface IPlannerService
{
    Task<JsonElement> GetCatalogAsync(CancellationToken ct);

    Task<JsonElement> GeneratePlanAsync(PlanRequest request, CancellationToken ct);
}

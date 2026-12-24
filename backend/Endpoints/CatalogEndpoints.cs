using Fleet.Api.Services;

namespace Fleet.Api.Endpoints;

public static class CatalogEndpoints
{
    public static IEndpointRouteBuilder MapCatalogEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/catalog", async (IPlannerService planner, CancellationToken ct) =>
                Results.Ok(await planner.GetCatalogAsync(ct)))
            .WithName("GetCatalog")
            .WithSummary("Retrieves routes, vans, product metadata, and the suggested forecast date.")
            .WithDescription("Reads the active CSV dataset through the Python planner worker.")
            .Produces(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status503ServiceUnavailable)
            .ProducesProblem(StatusCodes.Status500InternalServerError);

        return app;
    }
}

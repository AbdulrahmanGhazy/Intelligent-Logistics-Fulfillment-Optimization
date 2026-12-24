using System.Text.Json;

using Fleet.Api.Contracts;
using Fleet.Api.Data;
using Fleet.Api.Domain;
using Fleet.Api.Services;

using Microsoft.EntityFrameworkCore;

namespace Fleet.Api.Endpoints;

public static class RunsEndpoints
{
    private const int PageSize = 50;

    public static IEndpointRouteBuilder MapRunsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/runs")
            .WithTags("Runs");

        group.MapPost("/", CreateRunAsync)
            .WithName("CreateRun")
            .WithSummary("Generates and saves a new loading plan.")
            .WithDescription("Runs the demand forecaster and C++ solver, then persists the scenario and allocation snapshot.")
            .Produces<RunDetailResponse>(StatusCodes.Status201Created)
            .Produces(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity)
            .ProducesProblem(StatusCodes.Status503ServiceUnavailable);

        group.MapGet("/", GetRunsAsync)
            .WithName("GetRuns")
            .WithSummary("Lists the most recent saved runs.")
            .Produces<List<RunSummaryResponse>>(StatusCodes.Status200OK);

        group.MapGet("/{id:long}", GetRunByIdAsync)
            .WithName("GetRunById")
            .WithSummary("Retrieves a saved loading plan by ID.")
            .Produces<RunDetailResponse>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status404NotFound);

        group.MapGet("/{id:long}/export", ExportRunCsvAsync)
            .WithName("ExportRunCsv")
            .WithSummary("Exports a saved loading plan as CSV.")
            .Produces(StatusCodes.Status200OK, contentType: "text/csv")
            .Produces(StatusCodes.Status404NotFound);

        return app;
    }

    private static async Task<IResult> CreateRunAsync(
        PlanRequest request,
        IPlannerService planner,
        FleetDbContext dbContext,
        CancellationToken ct)
    {
        if (!request.IsValid())
        {
            return Results.BadRequest(new
            {
                detail = "Select a route, van, date and positive history window."
            });
        }

        var result = await planner.GeneratePlanAsync(request, ct);
        var marginMinor = result
            .GetProperty("plan")
            .GetProperty("estimated_margin_minor")
            .GetInt64();

        var run = new SavedRun
        {
            Route = request.Route,
            Van = request.Van,
            ForecastDate = request.Date,
            CreatedAt = DateTimeOffset.UtcNow,
            MarginMinor = marginMinor,
            ResultJson = result.GetRawText()
        };

        dbContext.Runs.Add(run);
        await dbContext.SaveChangesAsync(ct);

        var response = new RunDetailResponse(run.Id, run.CreatedAt, result);
        return Results.Created($"/api/runs/{run.Id}", response);
    }

    private static async Task<IResult> GetRunsAsync(
        FleetDbContext dbContext,
        int? offset,
        CancellationToken ct)
    {
        var skipCount = Math.Max(offset ?? 0, 0);

        var runs = await dbContext.Runs
            .AsNoTracking()
            .OrderByDescending(r => r.Id)
            .Skip(skipCount)
            .Take(PageSize)
            .Select(r => new RunSummaryResponse(
                r.Id,
                r.CreatedAt,
                r.Route,
                r.Van,
                r.ForecastDate,
                r.MarginMinor))
            .ToListAsync(ct);

        return Results.Ok(runs);
    }

    private static async Task<IResult> GetRunByIdAsync(
        long id,
        FleetDbContext dbContext,
        CancellationToken ct)
    {
        var run = await dbContext.Runs.FindAsync([id], ct);
        if (run is null)
        {
            return Results.NotFound();
        }

        var result = JsonSerializer.Deserialize<JsonElement>(run.ResultJson);
        return Results.Ok(new RunDetailResponse(run.Id, run.CreatedAt, result));
    }

    private static async Task<IResult> ExportRunCsvAsync(
        long id,
        FleetDbContext dbContext,
        CancellationToken ct)
    {
        var run = await dbContext.Runs.FindAsync([id], ct);
        if (run is null)
        {
            return Results.NotFound();
        }

        var bytes = RunExportService.BuildCsvBytes(run);
        return Results.File(bytes, "text/csv", $"loading-plan-{id}.csv");
    }
}

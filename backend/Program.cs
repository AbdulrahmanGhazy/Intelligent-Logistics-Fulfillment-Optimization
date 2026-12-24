using Fleet.Api.Data;
using Fleet.Api.Endpoints;
using Fleet.Api.Extensions;
using Fleet.Api.Middleware;

var localFrontendDist = Path.GetFullPath(
    Path.Combine(Directory.GetCurrentDirectory(), "../frontend/dist"));

var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = args,
    WebRootPath = Directory.Exists(localFrontendDist) ? localFrontendDist : "wwwroot"
});

builder.Services.AddFleetServices(builder.Configuration);

var app = builder.Build();

await app.InitializeDatabaseAsync();

app.UseMiddleware<ExceptionHandlingMiddleware>();

app.UseSwagger();
app.UseSwaggerUI(options =>
{
    options.DisplayRequestDuration();
    options.EnableFilter();
});

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapCatalogEndpoints();
app.MapRunsEndpoints();

app.Run();

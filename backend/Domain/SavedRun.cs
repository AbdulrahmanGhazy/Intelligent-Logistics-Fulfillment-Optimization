namespace Fleet.Api.Domain;

public sealed class SavedRun
{
    public long Id { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public required string Route { get; set; }
    public required string Van { get; set; }
    public DateOnly ForecastDate { get; set; }
    public long MarginMinor { get; set; }
    public required string ResultJson { get; set; }
}

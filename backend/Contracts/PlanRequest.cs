namespace Fleet.Api.Contracts;

public sealed record PlanRequest(
    string Route,
    string Van,
    DateOnly Date,
    int Window = 30,
    long? Volume = null,
    long? Items = null)
{
    public bool IsValid() =>
        !string.IsNullOrWhiteSpace(Route) &&
        !string.IsNullOrWhiteSpace(Van) &&
        Date != default &&
        Window >= 1 &&
        (Volume is null or >= 0) &&
        (Items is null or >= 0);
}

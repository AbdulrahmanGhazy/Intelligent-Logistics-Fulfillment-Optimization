using System.Text.Json;

namespace Fleet.Api.Contracts;

public sealed record RunSummaryResponse(
    long Id,
    DateTimeOffset CreatedAt,
    string Route,
    string Van,
    DateOnly ForecastDate,
    long MarginMinor);

public sealed record RunDetailResponse(
    long Id,
    DateTimeOffset CreatedAt,
    JsonElement Result);

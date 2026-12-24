namespace Fleet.Api.Services;

public sealed class ScenarioValidationException(string message) : Exception(message);

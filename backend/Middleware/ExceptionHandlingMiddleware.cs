using Fleet.Api.Services;

namespace Fleet.Api.Middleware;

public sealed class ExceptionHandlingMiddleware(
    RequestDelegate next,
    ILogger<ExceptionHandlingMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (ScenarioValidationException ex)
        {
            await Results.Problem(ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity)
                .ExecuteAsync(context);
        }
        catch (TimeoutException ex)
        {
            await Results.Problem(ex.Message, statusCode: StatusCodes.Status503ServiceUnavailable)
                .ExecuteAsync(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            // Client disconnected; no response needed.
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Unhandled exception while processing request {Path}", context.Request.Path);
            await Results.Problem(
                detail: "The server could not complete the request.",
                statusCode: StatusCodes.Status500InternalServerError)
                .ExecuteAsync(context);
        }
    }
}

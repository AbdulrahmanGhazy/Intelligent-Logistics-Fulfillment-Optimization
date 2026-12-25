using System.Diagnostics;
using System.Text.Json;

using Fleet.Api.Contracts;

namespace Fleet.Api.Services;

public sealed class PlannerService(
    IConfiguration configuration,
    IHostEnvironment environment) : IPlannerService
{
    private const int MaxConcurrentWorkers = 2;
    private static readonly TimeSpan SlotWaitTimeout = TimeSpan.FromSeconds(10);
    private static readonly TimeSpan WorkerExecutionTimeout = TimeSpan.FromSeconds(65);
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly SemaphoreSlim _workerSlots = new(MaxConcurrentWorkers);

    public Task<JsonElement> GetCatalogAsync(CancellationToken ct) =>
        RunWorkerAsync("catalog", payload: null, ct);

    public Task<JsonElement> GeneratePlanAsync(PlanRequest request, CancellationToken ct) =>
        RunWorkerAsync("plan", payload: request, ct);

    private async Task<JsonElement> RunWorkerAsync(
        string command,
        PlanRequest? payload,
        CancellationToken ct)
    {
        var acquired = await _workerSlots.WaitAsync(SlotWaitTimeout, ct);
        if (!acquired)
        {
            throw new TimeoutException("Planner is busy. Try again shortly.");
        }

        try
        {
            var startInfo = CreateWorkerProcessInfo(command);

            using var process = Process.Start(startInfo)
                ?? throw new IOException("Cannot start planner worker process.");

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(WorkerExecutionTimeout);

            var stdoutTask = process.StandardOutput.ReadToEndAsync();
            var stderrTask = process.StandardError.ReadToEndAsync();

            try
            {
                if (payload is not null)
                {
                    var json = JsonSerializer.Serialize(payload, JsonOptions);
                    await process.StandardInput.WriteAsync(json);
                }

                process.StandardInput.Close();
                await process.WaitForExitAsync(timeoutCts.Token);
            }
            catch (OperationCanceledException)
            {
                if (!process.HasExited)
                {
                    process.Kill(entireProcessTree: true);
                }

                ct.ThrowIfCancellationRequested();
                throw new TimeoutException("Planner timed out.");
            }

            var errorOutput = await stderrTask;
            var standardOutput = await stdoutTask;

            return HandleWorkerResult(process.ExitCode, standardOutput, errorOutput);
        }
        finally
        {
            _workerSlots.Release();
        }
    }

    private ProcessStartInfo CreateWorkerProcessInfo(string command)
    {
        var projectRoot = configuration["Fleet:Root"]
            ?? Path.Combine(environment.ContentRootPath, "..");

        var pythonExecutable = configuration["Fleet:Python"]
            ?? (OperatingSystem.IsWindows() ? "py" : "python3");

        var startInfo = new ProcessStartInfo(pythonExecutable)
        {
            WorkingDirectory = Path.GetFullPath(projectRoot),
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true
        };

        if (pythonExecutable == "py")
        {
            startInfo.ArgumentList.Add("-3.13");
        }

        startInfo.ArgumentList.Add("-m");
        startInfo.ArgumentList.Add("scripts.planner_worker");
        startInfo.ArgumentList.Add(command);

        return startInfo;
    }

    private static JsonElement HandleWorkerResult(
        int exitCode,
        string standardOutput,
        string errorOutput)
    {
        if (exitCode == 2)
        {
            throw new ScenarioValidationException(errorOutput.Trim());
        }

        if (exitCode != 0)
        {
            var details = string.IsNullOrWhiteSpace(errorOutput)
                ? "No error details were reported."
                : errorOutput.Trim();
            throw new IOException($"Planner failed with exit code {exitCode}. {details}");
        }

        return JsonSerializer.Deserialize<JsonElement>(standardOutput);
    }
}

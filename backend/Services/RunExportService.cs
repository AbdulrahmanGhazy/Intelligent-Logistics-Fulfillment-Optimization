using System.Text;
using System.Text.Json;

using Fleet.Api.Domain;

namespace Fleet.Api.Services;

public static class RunExportService
{
    private const string CsvHeader =
        "product_id,estimated_demand,allocated_quantity,unallocated_demand,used_volume_cm3,estimated_margin_minor\r\n";

    private static readonly string[] NumericColumns =
    [
        "estimated_demand",
        "allocated_quantity",
        "unallocated_demand",
        "used_volume_cm3",
        "estimated_margin_minor"
    ];

    public static byte[] BuildCsvBytes(SavedRun run)
    {
        using var document = JsonDocument.Parse(run.ResultJson);
        var products = document.RootElement
            .GetProperty("plan")
            .GetProperty("products")
            .EnumerateArray();

        var csv = new StringBuilder(CsvHeader);

        foreach (var row in products)
        {
            var productId = row.GetProperty("product_id").GetString() ?? string.Empty;
            csv.Append(EscapeCsvField(productId));

            foreach (var column in NumericColumns)
            {
                csv.Append(',').Append(row.GetProperty(column).GetInt64());
            }

            csv.Append("\r\n");
        }

        return Encoding.UTF8.GetBytes(csv.ToString());
    }

    private static string EscapeCsvField(string value)
    {
        // Guard against spreadsheet formula injection when opened in Excel
        var trimmed = value.TrimStart();
        var safeValue = trimmed.StartsWith('=') ||
                        trimmed.StartsWith('+') ||
                        trimmed.StartsWith('-') ||
                        trimmed.StartsWith('@')
            ? "'" + value
            : value;

        return $"\"{safeValue.Replace("\"", "\"\"")}\"";
    }
}

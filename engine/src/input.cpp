#include "problem.hpp"

#include <climits>
#include <cstdint>
#include <fstream>
#include <stdexcept>
#include <string>
#include <unordered_set>
#include <nlohmann/json.hpp>

using namespace std;
using nlohmann::json;

long long read_int(const json& obj, const char* field, long long min_val = LLONG_MIN) {
    const auto& value = obj.at(field);
    if (!value.is_number_integer() ||
        (value.is_number_unsigned() && value.get<uint64_t>() > static_cast<uint64_t>(LLONG_MAX))) {
        throw runtime_error(string(field) + " must fit a signed 64-bit integer");
    }
    long long number = value.get<long long>();
    if (number < min_val) {
        throw runtime_error(string(field) + " is below its minimum");
    }
    return number;
}

Problem read_problem(const filesystem::path& path) {
    ifstream input(path);
    if (!input) {
        throw runtime_error("Cannot open " + path.string());
    }
    auto doc = json::parse(input);
    if (read_int(doc, "schema_version") != 1) {
        throw runtime_error("Unsupported solver input version");
    }
    Problem problem{
        read_int(doc, "max_volume_cm3", 0),
        read_int(doc, "max_items", 0),
        {}
    };
    const auto& products = doc.at("products").get_ref<const json::array_t&>();
    unordered_set<string> seen;
    for (const auto& row : products) {
        string id = row.at("product_id").get<string>();
        if (id.empty() || !seen.insert(id).second) {
            throw runtime_error("Product IDs must be nonempty and unique");
        }
        problem.products.push_back({
            id,
            read_int(row, "volume_cm3", 1),
            read_int(row, "unit_margin_minor"),
            read_int(row, "demand_limit", 0)
        });
    }
    return problem;
}

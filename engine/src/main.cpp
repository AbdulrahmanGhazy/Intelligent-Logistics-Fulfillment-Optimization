#include "problem.hpp"

#include <chrono>
#include <exception>
#include <iostream>
#include <stdexcept>
#include <vector>
#include <nlohmann/json.hpp>

using namespace std;
using nlohmann::json;

static double percent(long long used, long long capacity) {
    if (capacity <= 0) return 0.0;
    return (100.0 * static_cast<double>(used)) / static_cast<double>(capacity);
}

static json build_result_json(
    const Problem& problem,
    const vector<long long>& quantities,
    double execution_ms) {
    if (quantities.size() != problem.products.size()) {
        throw runtime_error("Expected one quantity for every input product");
    }

    long long total_items = 0;
    long long used_volume = 0;
    long long total_margin = 0;
    json products_out = json::array();

    for (size_t i = 0; i < problem.products.size(); i++) {
        const auto& product = problem.products[i];
        long long qty = quantities[i];

        if (qty < 0 || qty > product.demand_limit) {
            throw runtime_error("Allocated quantity violates demand limit for " + product.id);
        }

        long long item_volume = qty * product.volume_cm3;
        long long item_margin = qty * product.unit_margin_minor;

        total_items += qty;
        used_volume += item_volume;
        total_margin += item_margin;

        products_out.push_back({
            {"product_id", product.id},
            {"estimated_demand", product.demand_limit},
            {"allocated_quantity", qty},
            {"unallocated_demand", product.demand_limit - qty},
            {"used_volume_cm3", item_volume},
            {"estimated_margin_minor", item_margin}
        });
    }

    bool constraints_valid =
        total_items <= problem.max_items && used_volume <= problem.max_volume_cm3;
    if (!constraints_valid) {
        throw runtime_error("Allocated plan exceeds vehicle capacity limits");
    }

    return {
        {"status", "optimal"},
        {"constraints_valid", constraints_valid},
        {"execution_ms", execution_ms},
        {"quantities", quantities},
        {"total_items", total_items},
        {"used_volume_cm3", used_volume},
        {"estimated_margin_minor", total_margin},
        {"volume_utilization_pct", percent(used_volume, problem.max_volume_cm3)},
        {"item_utilization_pct", percent(total_items, problem.max_items)},
        {"products", products_out}
    };
}

int main(int argc, char** argv) {
    if (argc != 2) {
        cerr << "Usage: fleet_engine <solver_input.json>\n";
        return 1;
    }

    try {
        auto problem = read_problem(argv[1]);

        auto start = chrono::steady_clock::now();
        auto quantities = solve(problem);
        auto end = chrono::steady_clock::now();

        if (!quantities) {
            cout << R"({"status":"budget_exceeded"})" << '\n';
            return 2;
        }

        double execution_ms = chrono::duration<double, milli>(end - start).count();
        cout << build_result_json(problem, *quantities, execution_ms).dump() << '\n';
    } catch (const exception& e) {
        cerr << e.what() << '\n';
        return 1;
    }
}

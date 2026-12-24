#include "problem.hpp"

#include <chrono>
#include <exception>
#include <iostream>
#include <stdexcept>
#include <nlohmann/json.hpp>

using namespace std;
using nlohmann::json;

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
        double execution_ms = chrono::duration<double, milli>(end - start).count();

        if (!quantities) {
            cout << R"({"status":"budget_exceeded"})" << '\n';
            return 2;
        }
        if (quantities->size() != problem.products.size()) {
            throw runtime_error("Expected one quantity for every input product");
        }

        long long total_items = 0;
        long long used_volume = 0;
        long long total_margin = 0;
        json products_out = json::array();

        for (size_t i = 0; i < problem.products.size(); i++) {
            const auto& p = problem.products[i];
            long long qty = (*quantities)[i];
            if (qty < 0 || qty > p.demand_limit) {
                throw runtime_error("Allocated quantity violates demand limit for " + p.id);
            }
            long long item_vol = qty * p.volume_cm3;
            long long item_margin = qty * p.unit_margin_minor;
            total_items += qty;
            used_volume += item_vol;
            total_margin += item_margin;

            products_out.push_back({
                {"product_id", p.id},
                {"estimated_demand", p.demand_limit},
                {"allocated_quantity", qty},
                {"unallocated_demand", p.demand_limit - qty},
                {"used_volume_cm3", item_vol},
                {"estimated_margin_minor", item_margin}
            });
        }

        bool constraints_valid = total_items <= problem.max_items && used_volume <= problem.max_volume_cm3;
        if (!constraints_valid) {
            throw runtime_error("Allocated plan exceeds vehicle capacity limits");
        }

        double volume_pct = problem.max_volume_cm3 > 0
            ? (100.0 * static_cast<double>(used_volume)) / static_cast<double>(problem.max_volume_cm3)
            : 0.0;
        double item_pct = problem.max_items > 0
            ? (100.0 * static_cast<double>(total_items)) / static_cast<double>(problem.max_items)
            : 0.0;

        json result = {
            {"status", "optimal"},
            {"constraints_valid", constraints_valid},
            {"execution_ms", execution_ms},
            {"quantities", *quantities},
            {"total_items", total_items},
            {"used_volume_cm3", used_volume},
            {"estimated_margin_minor", total_margin},
            {"volume_utilization_pct", volume_pct},
            {"item_utilization_pct", item_pct},
            {"products", products_out}
        };
        cout << result.dump() << '\n';
    } catch (const exception& e) {
        cerr << e.what() << '\n';
        return 1;
    }
}

#include "problem.hpp"

using namespace std;

optional<vector<long long>> solve(const Problem& problem) {
    const auto& products = problem.products;
    const auto n = products.size();
    const long long max_volume = problem.max_volume_cm3;
    const long long max_items = problem.max_items;

    // products[i] contains volume_cm3, unit_margin_minor and demand_limit.
    // Fill quantity[i] with the selected units for product i.
    vector<long long> quantity(n, 0);

    // Implement your algorithm here, then return quantity.
    return nullopt;
}

#pragma once

#include <filesystem>
#include <optional>
#include <string>
#include <vector>

using namespace std;

struct Product {
    string id;
    long long volume_cm3;
    long long unit_margin_minor;
    long long demand_limit;
};

struct Problem {
    long long max_volume_cm3;
    long long max_items;
    vector<Product> products;
};

Problem read_problem(const std::filesystem::path& path);

// Return one quantity per product in input order; nullopt means the search budget was reached.
optional<vector<long long>> solve(const Problem& problem);

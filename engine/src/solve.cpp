#include "problem.hpp"

#include <algorithm>
#include <vector>

using namespace std;
#define int long long

int go(int idx, int rem_v, int rem_item, const Problem& problem,
       vector<vector<vector<int>>>& memo) {
    const auto& products = problem.products;
    const auto n = (int)products.size();
    if (idx >= n || rem_v <= 0 || rem_item <= 0) {
        return 0;
    }
    int& ret = memo[idx][rem_v][rem_item];
    if (~ret) return ret;
    auto x = products[idx];
    ret = go(idx + 1, rem_v, rem_item, problem, memo);
    int upper = min({x.demand_limit, rem_item, (x.volume_cm3 > 0) ? (rem_v / x.volume_cm3) : 0LL});
    for (int i = 1; i <= upper; i++) {
        ret = max(ret, go(idx + 1, rem_v - x.volume_cm3 * i, rem_item - i, problem, memo) + (x.unit_margin_minor * i));
    }
    return ret;
}

void build(int idx, int rem_v, int rem_item, const Problem& problem,
           vector<vector<vector<int>>>& memo, vector<int>& quantity) {
    const auto& products = problem.products;
    const auto n = (int)products.size();
    if (idx >= n || rem_v <= 0 || rem_item <= 0) {
        return;
    }
    auto x = products[idx];
    int optimal = go(idx, rem_v, rem_item, problem, memo);

    int upper = min({x.demand_limit, rem_item, (x.volume_cm3 > 0) ? (rem_v / x.volume_cm3) : 0LL});
    for (int i = 0; i <= upper; i++) {
        int cand = go(idx + 1, rem_v - x.volume_cm3 * i, rem_item - i, problem, memo) + (x.unit_margin_minor * i);
        if (optimal == cand) {
            quantity[idx] = i;
            build(idx + 1, rem_v - x.volume_cm3 * i, rem_item - i, problem, memo, quantity);
            return;
        }
    }
}
optional<vector<long long>> solve(const Problem& problem) {
    const auto& products = problem.products;
    const auto n = (int)products.size();
    const long long max_volume = problem.max_volume_cm3;
    const long long max_items = problem.max_items;

    vector<int> quantity(n, 0);
    if (n == 0 || max_volume <= 0 || max_items <= 0) {
        return quantity;
    }
    vector<vector<vector<int>>> memo(n, vector<vector<int>>(max_volume + 1, vector<int>(max_items + 1, -1)));
    int ret = go(0, max_volume, max_items, problem, memo);
    build(0, max_volume, max_items, problem, memo, quantity);
    return quantity;
}

#undef int

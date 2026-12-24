#include "problem.hpp"

#include <algorithm>
#include <climits>
#include <optional>
#include <unordered_map>
#include <vector>

using namespace std;
#define int long long

int go(int idx, int rem_v, int rem_item, const Problem& problem,
       vector<unordered_map<int, int>>& memo, const vector<int>& sufV, const vector<int>& sufC) {
    const auto& products = problem.products;
    const auto n = (int)products.size();
    if (idx >= n || rem_item <= 0) {
        return 0;
    }
    rem_v = min(rem_v, sufV[idx]);
    rem_item = min(rem_item, sufC[idx]);
    int key = rem_v * (problem.max_items + 1) + rem_item;
    auto it = memo[idx].find(key);
    if (it != memo[idx].end()) return it->second;
    auto x = products[idx];
    int ret = go(idx + 1, rem_v, rem_item, problem, memo, sufV, sufC);
    int upper = min({x.demand_limit, rem_item, (x.volume_cm3 > 0) ? (rem_v / x.volume_cm3) : LLONG_MAX});
    for (int i = 1; i <= upper; i++) {
        ret = max(ret, go(idx + 1, rem_v - x.volume_cm3 * i, rem_item - i, problem, memo, sufV, sufC) + (x.unit_margin_minor * i));
    }
    return memo[idx][key] = ret;
}

void build(int idx, int rem_v, int rem_item, const Problem& problem,
           vector<unordered_map<int, int>>& memo, const vector<int>& sufV, const vector<int>& sufC,
           vector<int>& quantity) {
    const auto& products = problem.products;
    const auto n = (int)products.size();
    if (idx >= n || rem_item <= 0) {
        return;
    }
    auto x = products[idx];
    int optimal = go(idx, rem_v, rem_item, problem, memo, sufV, sufC);

    int upper = min({x.demand_limit, rem_item, (x.volume_cm3 > 0) ? (rem_v / x.volume_cm3) : LLONG_MAX});
    for (int i = 0; i <= upper; i++) {
        int cand = go(idx + 1, rem_v - x.volume_cm3 * i, rem_item - i, problem, memo, sufV, sufC) + (x.unit_margin_minor * i);
        if (optimal == cand) {
            quantity[idx] = i;
            build(idx + 1, rem_v - x.volume_cm3 * i, rem_item - i, problem, memo, sufV, sufC, quantity);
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
    if (n == 0 || max_volume < 0 || max_items <= 0) {
        return quantity;
    }
    vector<int> sufV(n + 1, 0), sufC(n + 1, 0);
    for (int i = n - 1; i >= 0; i--) {
        const auto& x = products[i];
        int d = max<int>(0, min<int>(x.demand_limit, max_items));
        int fit = x.volume_cm3 > 0 ? min<int>(d, max_volume / x.volume_cm3) : d;
        sufC[i] = min<int>(max_items, sufC[i + 1] + fit);
        sufV[i] = min<int>(max_volume, sufV[i + 1] + fit * x.volume_cm3);
    }
    vector<unordered_map<int, int>> memo(n);
    build(0, max_volume, max_items, problem, memo, sufV, sufC, quantity);

    return quantity;
}
#undef int

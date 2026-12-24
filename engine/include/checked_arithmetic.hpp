#pragma once

#include <limits>
#include <stdexcept>

// All three inputs represent nonnegative amounts in minor currency units or capacity units.
inline long long add_product(long long total, long long quantity, long long unit_value) {
    if (quantity == 0) {
        return total;
    }

    if (unit_value < 0 || unit_value > (std::numeric_limits<long long>::max() - total) / quantity) {
        throw std::overflow_error("Loading plan exceeds signed 64-bit arithmetic");
    }

    return total + quantity * unit_value;
}

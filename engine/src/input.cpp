    #include "problem.hpp"

    #include <cstdint>
    #include <fstream>
    #include <limits>
    #include <stdexcept>
    #include <unordered_set>
    #include <nlohmann/json.hpp>

    using nlohmann::json;

    namespace {
    std::int64_t integer(const json& object, const char* field,
                         std::int64_t minimum = std::numeric_limits<std::int64_t>::min()) {
        const auto& value = object.at(field);
        if (!value.is_number_integer() ||
            (value.is_number_unsigned() &&
             value.get<std::uint64_t>() > std::numeric_limits<std::int64_t>::max())) {
            throw std::runtime_error(std::string(field) + " must fit a signed 64-bit integer");
        }
        auto number = value.get<std::int64_t>();
        if (number < minimum) {
            throw std::runtime_error(std::string(field) + " is below its minimum");
        }
        return number;
    }
    }

    Problem read_problem(const std::filesystem::path& path) {
        std::ifstream input(path);
        if (!input) {
            throw std::runtime_error("Cannot open " + path.string());
        }
        auto document = json::parse(input);
        if (integer(document, "schema_version") != 1) {
            throw std::runtime_error("Unsupported solver input version");
        }
        Problem problem{integer(document, "max_volume_cm3", 0),
                        integer(document, "max_items", 0), {}};
        const auto& products = document.at("products").get_ref<const json::array_t&>();
        std::unordered_set<std::string> ids;
        for (const auto& row : products) {
            auto id = row.at("product_id").get<std::string>();
            if (id.empty() || !ids.insert(id).second) {
                throw std::runtime_error("Product IDs must be nonempty and unique");
            }
            problem.products.push_back({id, integer(row, "volume_cm3", 1),
                                        integer(row, "unit_margin_minor"),
                                        integer(row, "demand_limit", 0)});
        }
        return problem;
    }

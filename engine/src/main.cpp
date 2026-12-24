#include "problem.hpp"

#include <iostream>
#include <stdexcept>
#include <nlohmann/json.hpp>

int main(int argc, char** argv) {
    if (argc != 2) {
        std::cerr << "Usage: fleet_engine <solver_input.json>\n";
        return 1;
    }

    try {
        auto problem = read_problem(argv[1]);
        std::cerr << "Loaded " << problem.products.size() << " products, "
                  << problem.max_volume_cm3 << " cm3, " << problem.max_items << " items\n";
        auto quantities = solve(problem);
        if (!quantities) {
            std::cout << R"({"status":"not_implemented"})" << '\n';
            return 2;
        }
        if (quantities->size() != problem.products.size()) {
            throw std::runtime_error("Expected one quantity for every input product");
        }
        std::cout << nlohmann::json{{"quantities", *quantities}}.dump() << '\n';
    } catch (const std::exception& e) {
        std::cerr << e.what() << '\n';
        return 1;
    }
}

cmake_minimum_required(VERSION 3.24)
project(fleet_engine LANGUAGES CXX)

add_executable(fleet_engine src/main.cpp src/input.cpp src/solve.cpp)
target_compile_features(fleet_engine PRIVATE cxx_std_20)
target_include_directories(fleet_engine PRIVATE include third_party)
set_target_properties(fleet_engine PROPERTIES CXX_EXTENSIONS OFF)

if(MINGW)
    target_link_options(fleet_engine PRIVATE -static-libgcc -static-libstdc++)
endif()

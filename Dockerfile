# syntax=docker/dockerfile:1
FROM node:24-bookworm AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM ubuntu:24.04 AS engine
RUN apt-get update && apt-get install -y --no-install-recommends cmake g++ make && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY engine/ ./
RUN cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j2

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY backend/Fleet.Api.csproj ./
RUN dotnet restore
COPY backend/ ./
RUN dotnet publish -c Release -o /publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pandas libstdc++6 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=api /publish/ ./
COPY --from=ui /ui/dist/ ./wwwroot/
COPY --from=engine /src/build/fleet_engine ./engine/build/fleet_engine
COPY scripts/ ./scripts/
ENV Fleet__Root=/app ASPNETCORE_HTTP_PORTS=8080
USER app
ENTRYPOINT ["dotnet", "Fleet.Api.dll"]

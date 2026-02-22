import { tool } from "ai";
import { z } from "zod";

// ─── Shared types ─────────────────────────────────────────────────────────────

interface GeoResult {
  latitude: number;
  longitude: number;
  name: string;
  country: string;
}

interface OpenMeteoResponse {
  current: {
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
  };
}

export interface WeatherSuccess {
  location: string;
  condition: string;
  temperature: string;
  feelsLike: string;
  humidity: string;
  windSpeed: string;
}

export interface WeatherError {
  error: string;
}

export type WeatherResult = WeatherSuccess | WeatherError;

// ─── Shared execute function (used by AI SDK tool and LangChain tool) ─────────

function describeWeatherCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code <= 49) return "Foggy";
  if (code <= 67) return "Rainy";
  if (code <= 77) return "Snowy";
  if (code <= 99) return "Thunderstorm";
  return "Unknown";
}

export async function executeWeather({
  location,
}: {
  location: string;
}): Promise<WeatherResult> {
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1&language=en&format=json`,
  );
  const geoData = (await geoRes.json()) as { results?: GeoResult[] };

  if (!geoData.results?.length) {
    return { error: `Location "${location}" not found.` };
  }

  const { latitude, longitude, name, country } = geoData.results[0]!;

  const weatherRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code` +
      `&temperature_unit=celsius&wind_speed_unit=kmh`,
  );
  const weatherData = (await weatherRes.json()) as OpenMeteoResponse;
  const c = weatherData.current;

  return {
    location: `${name}, ${country}`,
    condition: describeWeatherCode(c.weather_code),
    temperature: `${c.temperature_2m}°C`,
    feelsLike: `${c.apparent_temperature}°C`,
    humidity: `${c.relative_humidity_2m}%`,
    windSpeed: `${c.wind_speed_10m} km/h`,
  };
}

// ─── AI SDK tool wrapper ──────────────────────────────────────────────────────

export const weatherTool = tool({
  description:
    "Get current weather conditions for any city or location in the world.",
  parameters: z.object({
    location: z
      .string()
      .describe("City name or location, e.g. 'Tokyo' or 'New York, NY'"),
  }),
  execute: executeWeather,
});

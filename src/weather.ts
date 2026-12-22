export type Conditions = {
  weather_code: number;
  wind_direction_10m: number;
  wind_gusts_10m: number;
  wind_speed_10m: number;
  cloud_cover: number;
};
export function nepal(now: number, current?: Conditions) {
  const local = new Date(now + 345 * 60000),
    day = (local.getTime() - Date.UTC(local.getUTCFullYear(), 0, 1)) / 86400000;
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60;
  // NOAA fractional-year approximation, local solar time at Kathmandu (UTC+05:45).
  const lat = (27.7172 * Math.PI) / 180;
  const year = local.getUTCFullYear();
  const phase =
    (2 * Math.PI * (day - 0.5)) / ((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000);
  const { sin, cos } = Math;
  const correction =
    229.18 *
    (0.000075 +
      0.001868 * cos(phase) -
      0.032077 * sin(phase) -
      0.014615 * cos(2 * phase) -
      0.040849 * sin(2 * phase));
  const declination =
    0.006918 -
    0.399912 * cos(phase) +
    0.070257 * sin(phase) -
    0.006758 * cos(2 * phase) +
    0.000907 * sin(2 * phase) -
    0.002697 * cos(3 * phase) +
    0.00148 * sin(3 * phase);
  const angle = ((minutes + correction + 4 * 85.324 - 345 - 720) * Math.PI) / 720;
  const elevation = sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(angle);
  // Facing south at spawn: east is -X, north is +Z.
  const sunX = cos(declination) * sin(angle);
  const sunZ = cos(lat) * sin(declination) - sin(lat) * cos(declination) * cos(angle);
  const daylight = Math.max(0, Math.min(1, (elevation + 0.095) / 0.17));
  const code = current?.weather_code ?? 0,
    snow = (code >= 71 && code <= 77) || code === 85 || code === 86,
    storm = code >= 95,
    rain = !snow && code >= 51,
    fog = code === 45 || code === 48;
  const clouds = Math.max((current?.cloud_cover ?? 0) / 100, rain || snow ? 0.9 : fog ? 0.75 : 0);
  return {
    daylight,
    sunX,
    sunZ,
    elevation,
    clouds,
    rain,
    snow,
    storm,
    fog,
    wind: Math.min(1.45, 0.16 + (current?.wind_speed_10m ?? 5) / 18),
    gust: Math.min(
      1.25,
      Math.max(0, (current?.wind_gusts_10m ?? 13) - (current?.wind_speed_10m ?? 5)) / 11,
    ),
    direction: ((current?.wind_direction_10m ?? 90) * Math.PI) / 180,
    time: local.toISOString().slice(11, 16),
  };
}
export function watchWeather(set: (current?: Conditions) => void) {
  const controller = new AbortController();
  async function update() {
    try {
      const response = await fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=27.7172&longitude=85.324&current=weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m&timezone=Asia%2FKathmandu",
        { signal: controller.signal },
      );
      if (!response.ok) throw Error("Weather unavailable");
      const { current } = await response.json();
      if (
        ![
          current?.weather_code,
          current?.wind_direction_10m,
          current?.wind_gusts_10m,
          current?.cloud_cover,
          current?.wind_speed_10m,
        ].every(Number.isFinite)
      )
        throw Error("Missing conditions");
      if (!controller.signal.aborted) set(current);
    } catch {
      if (!controller.signal.aborted) set();
    }
  }
  update();
  const timer = window.setInterval(update, 900000);
  return () => {
    controller.abort();
    clearInterval(timer);
  };
}

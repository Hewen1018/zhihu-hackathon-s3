export interface WeatherCheckResult {
  summary: string | null;
  sourceUrl: string | null;
}

const WEATHER_CODE_ZH: Record<number, string> = {
  0: "晴朗",
  1: "大部晴朗",
  2: "局部多云",
  3: "阴天",
  45: "有雾",
  48: "雾凇",
  51: "小毛毛雨",
  53: "毛毛雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  80: "阵雨",
  95: "雷阵雨",
};

export async function fetchCityWeather(
  city: string,
  startDate: string
): Promise<WeatherCheckResult> {
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        city
      )}&count=1&language=zh&format=json`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!geoRes.ok) {
      return { summary: null, sourceUrl: null };
    }
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ latitude: number; longitude: number; name: string }>;
    };
    const loc = geoJson.results?.[0];
    if (!loc) {
      return { summary: null, sourceUrl: null };
    }

    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=Asia%2FShanghai`;
    const wxRes = await fetch(forecastUrl, {
      signal: AbortSignal.timeout(5000),
    });
    if (!wxRes.ok) {
      return { summary: null, sourceUrl: null };
    }
    const wxJson = (await wxRes.json()) as {
      daily?: {
        time: string[];
        weathercode: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
      };
    };

    const daily = wxJson.daily;
    if (!daily?.time?.length) {
      return { summary: null, sourceUrl: null };
    }

    const idx = daily.time.indexOf(startDate);
    const targetIdx = idx >= 0 ? idx : 0;
    const dateLabel = daily.time[targetIdx];
    const desc = WEATHER_CODE_ZH[daily.weathercode[targetIdx]] ?? "天气平稳";
    const tMin = Math.round(daily.temperature_2m_min[targetIdx]);
    const tMax = Math.round(daily.temperature_2m_max[targetIdx]);

    return {
      summary: `${loc.name}近期天气（${dateLabel}）：${desc}，${tMin}°C ~ ${tMax}°C（来源：Open-Meteo）`,
      sourceUrl: "https://open-meteo.com/",
    };
  } catch {
    return { summary: null, sourceUrl: null };
  }
}

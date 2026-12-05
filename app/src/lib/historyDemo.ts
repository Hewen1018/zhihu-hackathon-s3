export type FootprintSpotCategory = "sight" | "restaurant";

export interface DemoFootprintSpot {
  id: string;
  name: string;
  shortLabel: string;
  category: FootprintSpotCategory;
  district: string;
  day: number;
  timeHint: string;
  address: string;
  hoursNote: string;
  summary: string;
  tags: string[];
  lon: number;
  lat: number;
  labelSide: "left" | "right" | "top" | "bottom";
  defaultLit: boolean;
}

export interface CityGeoEntry {
  name: string;
  provinceAdcode: string;
  provinceName: string;
  lon: number;
  lat: number;
}

export const CHINA_CITY_COORDS: CityGeoEntry[] = [
  { name: "南京", provinceAdcode: "320000", provinceName: "江苏省", lon: 118.7969, lat: 32.0603 },
  { name: "苏州", provinceAdcode: "320000", provinceName: "江苏省", lon: 120.5853, lat: 31.2989 },
  { name: "扬州", provinceAdcode: "320000", provinceName: "江苏省", lon: 119.4129, lat: 32.3942 },
  { name: "无锡", provinceAdcode: "320000", provinceName: "江苏省", lon: 120.3119, lat: 31.4912 },
  { name: "杭州", provinceAdcode: "330000", provinceName: "浙江省", lon: 120.1536, lat: 30.2875 },
  { name: "宁波", provinceAdcode: "330000", provinceName: "浙江省", lon: 121.544, lat: 29.8683 },
  { name: "上海", provinceAdcode: "310000", provinceName: "上海市", lon: 121.4737, lat: 31.2304 },
  { name: "北京", provinceAdcode: "110000", provinceName: "北京市", lon: 116.4074, lat: 39.9042 },
  { name: "天津", provinceAdcode: "120000", provinceName: "天津市", lon: 117.2009, lat: 39.0842 },
  { name: "成都", provinceAdcode: "510000", provinceName: "四川省", lon: 104.0665, lat: 30.5723 },
  { name: "重庆", provinceAdcode: "500000", provinceName: "重庆市", lon: 106.5516, lat: 29.563 },
  { name: "西安", provinceAdcode: "610000", provinceName: "陕西省", lon: 108.9398, lat: 34.3416 },
  { name: "广州", provinceAdcode: "440000", provinceName: "广东省", lon: 113.2644, lat: 23.1291 },
  { name: "深圳", provinceAdcode: "440000", provinceName: "广东省", lon: 114.0579, lat: 22.5431 },
  { name: "珠海", provinceAdcode: "440000", provinceName: "广东省", lon: 113.5767, lat: 22.2707 },
  { name: "厦门", provinceAdcode: "350000", provinceName: "福建省", lon: 118.0894, lat: 24.4798 },
  { name: "福州", provinceAdcode: "350000", provinceName: "福建省", lon: 119.2965, lat: 26.0745 },
  { name: "青岛", provinceAdcode: "370000", provinceName: "山东省", lon: 120.3826, lat: 36.0671 },
  { name: "济南", provinceAdcode: "370000", provinceName: "山东省", lon: 117.1205, lat: 36.6519 },
  { name: "长沙", provinceAdcode: "430000", provinceName: "湖南省", lon: 112.9388, lat: 28.2282 },
  { name: "武汉", provinceAdcode: "420000", provinceName: "湖北省", lon: 114.3054, lat: 30.5931 },
  { name: "昆明", provinceAdcode: "530000", provinceName: "云南省", lon: 102.8329, lat: 24.8801 },
  { name: "大理", provinceAdcode: "530000", provinceName: "云南省", lon: 100.2257, lat: 25.5894 },
  { name: "丽江", provinceAdcode: "530000", provinceName: "云南省", lon: 100.2278, lat: 26.855 },
  { name: "桂林", provinceAdcode: "450000", provinceName: "广西壮族自治区", lon: 110.2991, lat: 25.2742 },
  { name: "三亚", provinceAdcode: "460000", provinceName: "海南省", lon: 109.5119, lat: 18.2528 },
  { name: "海口", provinceAdcode: "460000", provinceName: "海南省", lon: 110.1983, lat: 20.044 },
  { name: "合肥", provinceAdcode: "340000", provinceName: "安徽省", lon: 117.2272, lat: 31.8206 },
  { name: "黄山", provinceAdcode: "340000", provinceName: "安徽省", lon: 118.3375, lat: 29.7147 },
  { name: "南昌", provinceAdcode: "360000", provinceName: "江西省", lon: 115.8582, lat: 28.6829 },
  { name: "郑州", provinceAdcode: "410000", provinceName: "河南省", lon: 113.6254, lat: 34.7466 },
  { name: "洛阳", provinceAdcode: "410000", provinceName: "河南省", lon: 112.454, lat: 34.6197 },
  { name: "太原", provinceAdcode: "140000", provinceName: "山西省", lon: 112.5489, lat: 37.8706 },
  { name: "石家庄", provinceAdcode: "130000", provinceName: "河北省", lon: 114.5149, lat: 38.0428 },
  { name: "沈阳", provinceAdcode: "210000", provinceName: "辽宁省", lon: 123.4315, lat: 41.8057 },
  { name: "大连", provinceAdcode: "210000", provinceName: "辽宁省", lon: 121.6147, lat: 38.914 },
  { name: "长春", provinceAdcode: "220000", provinceName: "吉林省", lon: 125.3235, lat: 43.8171 },
  { name: "哈尔滨", provinceAdcode: "230000", provinceName: "黑龙江省", lon: 126.535, lat: 45.8038 },
  { name: "贵阳", provinceAdcode: "520000", provinceName: "贵州省", lon: 106.6302, lat: 26.6477 },
  { name: "兰州", provinceAdcode: "620000", provinceName: "甘肃省", lon: 103.8343, lat: 36.0611 },
  { name: "西宁", provinceAdcode: "630000", provinceName: "青海省", lon: 101.7782, lat: 36.6171 },
  { name: "银川", provinceAdcode: "640000", provinceName: "宁夏回族自治区", lon: 106.2309, lat: 38.4872 },
  { name: "呼和浩特", provinceAdcode: "150000", provinceName: "内蒙古自治区", lon: 111.7492, lat: 40.8426 },
  { name: "拉萨", provinceAdcode: "540000", provinceName: "西藏自治区", lon: 91.1721, lat: 29.6525 },
  { name: "乌鲁木齐", provinceAdcode: "650000", provinceName: "新疆维吾尔自治区", lon: 87.6168, lat: 43.8256 },
  { name: "香港", provinceAdcode: "810000", provinceName: "香港特别行政区", lon: 114.1694, lat: 22.3193 },
  { name: "澳门", provinceAdcode: "820000", provinceName: "澳门特别行政区", lon: 113.5439, lat: 22.1987 },
  { name: "台北", provinceAdcode: "710000", provinceName: "台湾省", lon: 121.5654, lat: 25.033 },
];

export function matchCityGeo(cityName: string): CityGeoEntry | null {
  const normalized = cityName.replace(/市$/, "").trim();
  if (!normalized) return null;
  return (
    CHINA_CITY_COORDS.find(
      (c) => normalized === c.name || normalized.includes(c.name) || c.name.includes(normalized)
    ) ?? null
  );
}

export const NANJING_DEMO_META = {
  id: "demo-nanjing",
  city: "南京",
  provinceAdcode: "320000",
  provinceName: "江苏省",
  dateLabel: "2026-11-15 · 2 天（示例行程）",
  lon: 118.7969,
  lat: 32.0603,
} as const;

export const NANJING_DEMO_SPOTS: DemoFootprintSpot[] = [
  {
    id: "nj-laomendong",
    name: "老门东历史文化街区",
    shortLabel: "老门东",
    category: "sight",
    district: "秦淮区",
    day: 1,
    timeHint: "第 1 天 下午",
    address: "南京市秦淮区剪子巷一带（近中华门城墙）",
    hoursNote: "街区全天开放，商户营业时间以现场为准",
    summary: "青砖老巷与明清风貌街区，平路好走、小吃集中，紧挨着明城墙，适合慢逛拍照。",
    tags: ["老街", "平路", "城墙"],
    lon: 118.7832,
    lat: 32.0085,
    labelSide: "right",
    defaultLit: true,
  },
  {
    id: "nj-fuzimiao",
    name: "夫子庙 · 秦淮河",
    shortLabel: "夫子庙",
    category: "sight",
    district: "秦淮区",
    day: 1,
    timeHint: "第 1 天 傍晚",
    address: "南京市秦淮区贡院街一带",
    hoursNote: "街区全天开放，画舫与展馆时段以景区公告为准",
    summary: "秦淮河畔历史街区，傍晚亮灯后沿河散步、看游船很有金陵夜色氛围。",
    tags: ["夜景", "沿河散步"],
    lon: 118.7888,
    lat: 32.0206,
    labelSide: "left",
    defaultLit: true,
  },
  {
    id: "nj-dapaidang",
    name: "南京大牌档（夫子庙平江府店）",
    shortLabel: "南京大牌档",
    category: "restaurant",
    district: "秦淮区",
    day: 1,
    timeHint: "第 1 天 晚餐",
    address: "南京市秦淮区大石坝街 48 号",
    hoursNote: "参考营业 11:00–14:30、16:30–22:00（以门店为准）",
    summary: "经典金陵风味聚餐馆，美龄粥、盐水鸭、烤鸭包适合朋友拼桌分食。",
    tags: ["金陵菜", "适合聚餐"],
    lon: 118.7958,
    lat: 32.0202,
    labelSide: "right",
    defaultLit: true,
  },
  {
    id: "nj-liji",
    name: "李记清真馆（打钉巷店）",
    shortLabel: "李记清真馆",
    category: "restaurant",
    district: "秦淮区",
    day: 1,
    timeHint: "第 1 天 小吃",
    address: "南京市秦淮区评事街打钉巷 1 号（近朝天宫）",
    hoursNote: "参考 05:30 起营业，以门店实际售罄与营业为准",
    summary: "老城南口碑牛肉锅贴与牛肉馄饨，外皮焦脆、肉汁足，高峰时段容易排队。",
    tags: ["牛肉锅贴", "老城南"],
    lon: 118.7718,
    lat: 32.0285,
    labelSide: "left",
    defaultLit: false,
  },
  {
    id: "nj-xiaopanji",
    name: "小潘记鸭血粉丝汤",
    shortLabel: "小潘记",
    category: "restaurant",
    district: "秦淮区",
    day: 1,
    timeHint: "第 1 天 午餐",
    address: "南京市秦淮区中山东路 198 号龙台国际大厦一楼",
    hoursNote: "参考营业 08:00–20:00（以门店为准）",
    summary: "本地常去的人气鸭血粉丝汤配锅巴，出餐快、人均亲民，适合中途垫肚子。",
    tags: ["鸭血粉丝汤", "简餐"],
    lon: 118.7952,
    lat: 32.0428,
    labelSide: "left",
    defaultLit: false,
  },
  {
    id: "nj-xuanwuhu",
    name: "玄武湖公园",
    shortLabel: "玄武湖",
    category: "sight",
    district: "玄武区",
    day: 2,
    timeHint: "第 2 天 上午",
    address: "南京市玄武区玄武巷 1 号",
    hoursNote: "公园免费开放，具体时段以园区公告为准",
    summary: "紧邻明城墙与鸡鸣寺的城市大湖，环湖平路宽阔，走累了随时能在树荫长椅歇脚。",
    tags: ["湖景", "平路", "歇脚"],
    lon: 118.7975,
    lat: 32.0735,
    labelSide: "right",
    defaultLit: true,
  },
  {
    id: "nj-jiming",
    name: "鸡鸣汤包（太平门店）",
    shortLabel: "鸡鸣汤包",
    category: "restaurant",
    district: "玄武区",
    day: 2,
    timeHint: "第 2 天 午间",
    address: "南京市玄武区太平门街 10 号",
    hoursNote: "参考营业 06:00–20:00（以门店为准）",
    summary: "南京老牌菊花形汤包配鸭血粉丝汤，逛完玄武湖和鸡鸣寺顺路就能吃到。",
    tags: ["汤包", "顺路老店"],
    lon: 118.8085,
    lat: 32.0585,
    labelSide: "right",
    defaultLit: true,
  },
  {
    id: "nj-xianfeng",
    name: "先锋书店（五台山总店）",
    shortLabel: "先锋书店",
    category: "sight",
    district: "鼓楼区",
    day: 2,
    timeHint: "第 2 天 下午",
    address: "南京市鼓楼区广州路 173 号",
    hoursNote: "参考营业 10:00–21:00（节假日以门店公告为准）",
    summary: "由地下车库改造的独立书店，适合下午避晒避雨慢慢翻书、盖章和寄明信片。",
    tags: ["室内", "书店", "文创"],
    lon: 118.7655,
    lat: 32.0498,
    labelSide: "left",
    defaultLit: false,
  },
  {
    id: "nj-njbwy",
    name: "南京博物院",
    shortLabel: "南京博物院",
    category: "sight",
    district: "玄武区",
    day: 2,
    timeHint: "第 2 天 下午",
    address: "南京市玄武区中山东路 321 号",
    hoursNote: "需提前预约，闭馆与放票时间以官方公告为准",
    summary: "大型综合博物馆，历史馆与民国馆都很耐看，建议预留 2 至 3 小时。",
    tags: ["博物馆", "室内", "需预约"],
    lon: 118.8295,
    lat: 32.0405,
    labelSide: "top",
    defaultLit: false,
  },
];

export const DEFAULT_LIT_NANJING_IDS: string[] = NANJING_DEMO_SPOTS.filter(
  (s) => s.defaultLit
).map((s) => s.id);

export const VALID_NANJING_SPOT_IDS = new Set<string>(
  NANJING_DEMO_SPOTS.map((s) => s.id)
);

/** 南京主城地图自然地标参考轮廓（用于增强空间辨识度，非精确测绘图） */
export const NANJING_WATER_AND_HILL = {
  xuanwuLake: [
    [118.786, 32.078],
    [118.795, 32.083],
    [118.807, 32.081],
    [118.812, 32.073],
    [118.807, 32.065],
    [118.794, 32.064],
    [118.785, 32.07],
  ] as Array<[number, number]>,
  zijinHill: [
    [118.819, 32.075],
    [118.836, 32.083],
    [118.856, 32.079],
    [118.858, 32.058],
    [118.842, 32.052],
    [118.823, 32.059],
  ] as Array<[number, number]>,
  yangtzeRiver: [
    [118.724, 32.056],
    [118.732, 32.072],
    [118.742, 32.088],
    [118.756, 32.094],
  ] as Array<[number, number]>,
  qinhuaiRiver: [
    [118.752, 32.036],
    [118.765, 32.022],
    [118.778, 32.016],
    [118.789, 32.019],
    [118.802, 32.02],
    [118.814, 32.013],
    [118.826, 32.005],
  ] as Array<[number, number]>,
};

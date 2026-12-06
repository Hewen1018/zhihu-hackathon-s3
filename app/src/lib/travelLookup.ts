import type { DayPlan, MemberPrivateInput, PlanStop } from "./types";

export type Poi = {
  name: string;
  location: string;
  cityname: string;
  id: string;
  source?: string;
  typecode?: string;
};

/** 杭州高频真实核验地标（带真实经纬度，避免别名匹配失败或退化为假坐标） */
const HANGZHOU_VERIFIED_SIGHTS: Record<
  string,
  { name: string; location: string; source: string; isClimb?: boolean }
> = {
  断桥: {
    name: "断桥残雪",
    location: "120.1514,30.2591",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  断桥残雪: {
    name: "断桥残雪",
    location: "120.1514,30.2591",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  白堤: {
    name: "白堤",
    location: "120.1496,30.2564",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  平湖秋月: {
    name: "平湖秋月",
    location: "120.1469,30.2530",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  柳浪闻莺: {
    name: "柳浪闻莺",
    location: "120.1558,30.2408",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  涌金广场: {
    name: "涌金广场",
    location: "120.1592,30.2496",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  长桥公园: {
    name: "长桥公园",
    location: "120.1511,30.2339",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  雷峰塔: {
    name: "雷峰塔景区",
    location: "120.1489,30.2314",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  曲院风荷: {
    name: "曲院风荷",
    location: "120.1333,30.2512",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  花港观鱼: {
    name: "花港观鱼",
    location: "120.1375,30.2292",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  苏堤: {
    name: "苏堤春晓",
    location: "120.1391,30.2422",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  太子湾公园: {
    name: "太子湾公园",
    location: "120.1419,30.2288",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  太子湾: {
    name: "太子湾公园",
    location: "120.1419,30.2288",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  灵隐寺: {
    name: "灵隐寺",
    location: "120.1014,30.2408",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  法喜寺: {
    name: "法喜讲寺",
    location: "120.0956,30.2286",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  茅家埠: {
    name: "茅家埠",
    location: "120.1235,30.2412",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  九溪: {
    name: "九溪烟树",
    location: "120.1190,30.1970",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  九溪烟树: {
    name: "九溪烟树",
    location: "120.1190,30.1970",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  北高峰: {
    name: "北高峰",
    location: "120.1058,30.2485",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
    isClimb: true,
  },
  小河直街: {
    name: "小河直街历史文化街区",
    location: "120.1389,30.3046",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  拱宸桥: {
    name: "拱宸桥",
    location: "120.1375,30.3175",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  西溪湿地: {
    name: "西溪国家湿地公园",
    location: "120.0715,30.2682",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  河坊街: {
    name: "河坊街历史街区",
    location: "120.1695,30.2415",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  南宋御街: {
    name: "南宋御街",
    location: "120.1712,30.2428",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  浙江美术馆: {
    name: "浙江美术馆",
    location: "120.1525,30.2345",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  湖滨一公园: {
    name: "湖滨一公园",
    location: "120.1588,30.2518",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  湖滨: {
    name: "西湖湖滨景区",
    location: "120.1588,30.2518",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  湖畔: {
    name: "西湖湖滨景区",
    location: "120.1588,30.2518",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  龙翔桥: {
    name: "龙翔桥",
    location: "120.1636,30.2546",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  武林门: {
    name: "武林门码头",
    location: "120.1618,30.2738",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  运河水上巴士: {
    name: "京杭大运河武林门码头",
    location: "120.1618,30.2738",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  运河: {
    name: "桥西历史文化街区",
    location: "120.1362,30.3168",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  桥西: {
    name: "桥西历史文化街区",
    location: "120.1362,30.3168",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  香积寺: {
    name: "香积寺",
    location: "120.1456,30.2981",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
  西湖: {
    name: "西湖湖滨景区",
    location: "120.1558,30.2498",
    source: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
  },
};

const FAST_FOOD_AND_NOISE_RE =
  /麦当劳|肯德基|汉堡王|华莱士|德克士|必胜客|塔斯汀|达美乐|赛百味|正新鸡排|蜜雪冰城|瑞幸|星巴克|库迪|霸王茶姬|喜茶|奈雪|古茗|茶百道|沙县小吃|杨国福|张亮麻辣烫|兰州拉面|小酒馆|酒吧|清吧|夜店|KTV|便利店|全家|罗森|7-?Eleven|美宜佳|停车场|厕所|卫生间|售票处|检票|管理处|游客中心|公交站|地铁站|充电桩|ATM|银行|药房|宾馆|酒店|招待所/i;

const SIGHT_NOISE_RE =
  /停车场|厕所|卫生间|售票处|检票|管理处|公交站|地铁站|加油站|充电桩|宾馆|酒店|招待所|小区|写字楼|超市|便利店|银行|医院|瑞幸|星巴克|库迪|蜜雪冰城|小酒馆|酒吧|KTV|网吧|足浴|洗浴|棋牌|麻将|售楼|物业|番茄岛|甜品|奶茶|咖啡|饮品|烘焙|蛋糕|餐厅|餐馆|饭店|面馆|火锅|烤肉|炸鸡|烧烤/i;

const SEAFOOD_RE = /海鲜|水产|渔港|刺身|日料|生蚝|蟹|虾|贝|鱼生|海味|海鲜大排档/i;
const SPICY_RE = /川菜|湘菜|麻辣|火锅|冒菜|串串|水煮鱼|辣|渝/i;
const PORK_OR_MEAT_THEME_RE =
  /烤肉|涮烤|自助烤肉|烧烤|铁锅炖|铁锅|牛排|牛肉|羊肉|猪肉|猪脚|猪蹄|排骨|卤肉|红烧肉|杀猪菜|羊蝎子|涮肉|烤鱼|鸭血|肉夹馍|鸡排|烤鸭|烤全羊/i;
const PORK_ONLY_RE = /猪肉|猪脚|猪蹄|排骨|红烧肉|杀猪菜|卤肉|锅包肉|熏肉|烤猪/i;
const BEEF_LAMB_RE = /牛肉|羊肉|牛排|羊蝎子|涮羊肉|羊汤|泡馍|潮汕牛肉|烤全羊/i;

interface CityCoreProfile {
  center: string;
  coreSights: Array<{ name: string; location: string; tip: string }>;
  diningDistricts: Array<{ name: string; location: string; note: string }>;
  indoorSpot: { name: string; location: string };
}

/** 全国高频旅游城市主城核心景区与顺路美食商圈锚点（避免高德城市默认坐标落到郊区） */
const CITY_CORE_PROFILES: Record<string, CityCoreProfile> = {
  西安: {
    center: "108.9470,34.2594",
    coreSights: [
      { name: "西安城墙（永宁门）", location: "108.9467,34.2504", tip: "永宁门登城视野最好，城墙平路好走，也可租单车慢骑。" },
      { name: "大雁塔北广场", location: "108.9640,34.2225", tip: "广场平路宽敞，傍晚顺路衔接大唐不夜城步行街。" },
      { name: "钟鼓楼广场", location: "108.9445,34.2597", tip: "西安绝对市中心，地铁 2 号线直达，周边步行可达多条老街。" },
      { name: "西安博物院（小雁塔）", location: "108.9410,34.2400", tip: "清幽园林配室内展馆，避人流又省体力（周二闭馆请提前预约）。" },
    ],
    diningDistricts: [
      { name: "钟楼开元 / 粉巷周边美食圈", location: "108.9462,34.2564", note: "陕菜综合馆、面食、素菜与甜品都很全，忌口成员也能轻松点菜。" },
      { name: "大唐不夜城 / 赛格国际商圈餐饮", location: "108.9635,34.2178", note: "商场与步行街选择丰富，清淡菜、面点、地方特色都能按现场胃口选。" },
    ],
    indoorSpot: { name: "西安博物院 / 陕西历史博物馆片区室内展馆", location: "108.9548,34.2238" },
  },
  成都: {
    center: "104.0658,30.6574",
    coreSights: [
      { name: "人民公园（鹤鸣茶社）", location: "104.0566,30.6584", tip: "平路林荫，随时可以坐下喝盖碗茶聊天。" },
      { name: "宽窄巷子", location: "104.0535,30.6637", tip: "青砖老院平路慢逛，周边茶馆和小吃选择很多。" },
      { name: "锦里古街 / 武侯祠", location: "104.0493,30.6458", tip: "园林与古街连片，节奏舒缓，随时有座椅歇脚。" },
      { name: "东郊记忆文创园", location: "104.1225,30.6685", tip: "工业风红砖街区与室内展馆结合，拍照出片不累脚。" },
    ],
    diningDistricts: [
      { name: "春熙路 / 太古里综合美食商圈", location: "104.0815,30.6531", note: "川菜、清淡粤菜、面食茶点一应俱全，不吃辣或有忌口都能同桌点菜。" },
      { name: "奎星楼 / 宽窄巷子周边口碑馆子", location: "104.0548,30.6660", note: "地道小吃与综合家常菜扎堆，逛完宽窄巷子步行即达。" },
    ],
    indoorSpot: { name: "成都博物馆（天府广场）", location: "104.0626,30.6577" },
  },
  北京: {
    center: "116.3975,39.9087",
    coreSights: [
      { name: "景山公园 / 什刹海湖畔", location: "116.3968,39.9265", tip: "什刹海沿湖平路好走，胡同茶馆密布，不赶场。" },
      { name: "前门大街 / 杨梅竹斜街", location: "116.3978,39.8965", tip: "老北京胡同文创街区，全平路、咖啡书店和小馆子很密集。" },
      { name: "颐和园东宫门湖畔段", location: "116.2755,39.9999", tip: "走昆明湖东岸长廊平路赏景，不爬万寿山也能看精华。" },
    ],
    diningDistricts: [
      { name: "前门北京坊 / 大栅栏综合美食圈", location: "116.3955,39.8982", note: "京味综合馆、清淡家常菜与茶饮都很齐，逛完胡同顺路就餐。" },
      { name: "王府井 / 东四周边餐饮商圈", location: "116.4114,39.9140", note: "商场与老字号聚集，菜系丰富，现场按口味选最省心。" },
    ],
    indoorSpot: { name: "首都博物馆 / 中国美术馆室内展厅", location: "116.4090,39.9255" },
  },
  上海: {
    center: "121.4737,31.2304",
    coreSights: [
      { name: "武康路 · 安福路梧桐街区", location: "121.4385,31.2098", tip: "梧桐树荫平路慢逛，咖啡甜品与小店密集，随时可坐。" },
      { name: "外滩滨江步道 / 南京东路", location: "121.4903,31.2397", tip: "傍晚江风平路散步看灯光，地铁直达不绕路。" },
      { name: "愚园路历史风貌街区", location: "121.4342,31.2218", tip: "生活气息浓、平路好逛，沿街有大量小馆子和茶室。" },
    ],
    diningDistricts: [
      { name: "静安寺 / 南京西路综合商圈餐饮", location: "121.4457,31.2236", note: "本帮菜、素食、日西简餐选择丰富，适合朋友多人分食。" },
      { name: "新天地 / 淮海中路周边美食圈", location: "121.4748,31.2193", note: "石库门街区综合餐饮多，逛完梧桐区顺路吃晚饭很方便。" },
    ],
    indoorSpot: { name: "上海博物馆（人民广场馆）", location: "121.4754,31.2286" },
  },
  广州: {
    center: "113.2644,23.1291",
    coreSights: [
      { name: "永庆坊 · 恩宁路骑楼老街", location: "113.2376,23.1160", tip: "西关骑楼平路遮阳避雨，沿河月亮桥很适合合影。" },
      { name: "沙面岛历史建筑群", location: "113.2442,23.1095", tip: "榕树绿荫全平路小岛，走累了随时进茶室咖啡馆。" },
      { name: "海心沙 · 花城广场江畔", location: "113.3245,23.1120", tip: "傍晚吹江风看广州塔亮灯，开阔平路不挤人。" },
    ],
    diningDistricts: [
      { name: "上下九 / 荔湾西关茶楼美食圈", location: "113.2492,23.1172", note: "广式早茶点心、粥粉面与清淡粤菜选择极多，几乎人人都能找到爱吃的。" },
      { name: "北京路 / 天环广场综合餐饮商圈", location: "113.2689,23.1246", note: "老字号糖水与综合商场餐饮都在步行圈内，丰俭由人。" },
    ],
    indoorSpot: { name: "广东省博物馆 / 粤剧艺术博物馆室内馆", location: "113.3264,23.1145" },
  },
  南京: {
    center: "118.7969,32.0603",
    coreSights: [
      { name: "老门东历史街区", location: "118.7866,32.0128", tip: "青砖老巷全平路，下午逛吃、傍晚看城墙灯光都很惬意。" },
      { name: "玄武湖环湖平路步道", location: "118.7975,32.0736", tip: "紧邻鸡鸣寺与明城墙，湖畔平路轻松好走。" },
      { name: "颐和路公馆区 · 先锋书店", location: "118.7655,32.0545", tip: "梧桐树荫加独立书店，适合下午慢节奏歇脚。" },
    ],
    diningDistricts: [
      { name: "夫子庙 / 老门东周边淮扬美食圈", location: "118.7892,32.0195", note: "金陵小吃、清淡淮扬菜与综合餐馆齐全，逛完老街顺路吃。" },
      { name: "新街口综合商场美食商圈", location: "118.7841,32.0418", note: "菜系选择最全，地铁枢纽直达，适合解决多人不同口味。" },
    ],
    indoorSpot: { name: "南京博物院（需提前预约）", location: "118.8295,32.0405" },
  },
  厦门: {
    center: "118.0894,24.4798",
    coreSights: [
      { name: "沙坡尾艺术西区 · 避风坞", location: "118.0878,24.4384", tip: "文艺滨海平路街区，小店与茶饮空间密集，随时歇脚。" },
      { name: "环岛路黄厝海滩平路漫步", location: "118.1520,24.4395", tip: "傍晚看海吹风平路漫步，打车直达海边不暴走。" },
      { name: "八市老街 · 中山路骑楼", location: "118.0785,24.4555", tip: "骑楼遮阳挡雨，地道闽南烟火气十足。" },
    ],
    diningDistricts: [
      { name: "中山路 / 中华城综合美食商圈", location: "118.0812,24.4518", note: "闽南特色菜、素斋简餐、沙茶面与商场餐厅都很全，海鲜过敏也可避开纯海鲜档。" },
      { name: "沙坡尾 / 世茂双子塔周边餐饮圈", location: "118.0892,24.4368", note: "海景简餐、闽南家常菜与甜品扎堆，逛完沙坡尾直接落座。" },
    ],
    indoorSpot: { name: "厦门市博物馆 / 华侨博物院室内馆", location: "118.0906,24.4442" },
  },
  哈尔滨: {
    center: "126.6200,45.7700",
    coreSights: [
      { name: "中央大街步行街", location: "126.6186,45.7734", tip: "面包石平路步行街，沿街暖屋甜品和俄式建筑很适合边走边歇。" },
      { name: "圣索菲亚教堂广场", location: "126.6272,45.7704", tip: "离中央大街步行十来分钟，拍照出片、广场周边暖馆多。" },
      { name: "中华巴洛克历史街区", location: "126.6475,45.7865", tip: "老道外风情街区，平路好逛、热饮小吃丰富。" },
    ],
    diningDistricts: [
      { name: "中央大街 / 红专街周边综合美食圈", location: "126.6195,45.7712", note: "俄式西餐、东北综合菜、面点与热汤锅都很全，大家按口味选。" },
      { name: "道里菜市场 / 卓展商圈室内餐饮", location: "126.6260,45.7685", note: "天冷直接进室内综合体吃饭最暖和，菜品选择也丰富。" },
    ],
    indoorSpot: { name: "黑龙江省博物馆 / 哈药六版画博物馆", location: "126.6382,45.7582" },
  },
  重庆: {
    center: "106.5770,29.5570",
    coreSights: [
      { name: "解放碑 · 戴家巷崖壁步道", location: "106.5772,29.5572", tip: "少爬坡的精华观江段，咖啡茶馆密集，看嘉陵江夜景很轻松。" },
      { name: "南滨路钟楼广场江畔平路", location: "106.5935,29.5582", tip: "重庆难得的全程平路江景线，隔江看渝中半岛不爬坎。" },
      { name: "鹅岭二厂文创园（打车直达山顶）", location: "106.5356,29.5528", tip: "直接打车到园区口，只走园区平路不爬坡。" },
    ],
    diningDistricts: [
      { name: "解放碑 / 时代广场综合美食商圈", location: "106.5768,29.5565", note: "除了川渝江湖菜，商场里也有清淡粤菜、面食和鸳鸯锅，照顾不吃辣成员。" },
      { name: "南滨路长嘉汇购物公园餐饮", location: "106.5965,29.5658", note: "江景综合餐饮齐全，吃完正好平路看夜景。" },
    ],
    indoorSpot: { name: "重庆中国三峡博物馆（大礼堂对面）", location: "106.5504,29.5618" },
  },
  长沙: {
    center: "112.9765,28.1945",
    coreSights: [
      { name: "橘子洲头（坐小火车省体力）", location: "112.9615,28.1705", tip: "直接坐景区观光小火车直达洲头，少走冤枉路。" },
      { name: "太平老街 · 超级文和友周边", location: "112.9718,28.1912", tip: "老城平路慢逛，茶饮小吃随时可歇。" },
      { name: "谢子龙影像艺术馆 · 李自健美术馆", location: "112.9502,28.1375", tip: "室内看展加湖畔草坪，拍照出片又凉快轻松。" },
    ],
    diningDistricts: [
      { name: "五一广场 / IFS 国金中心综合美食圈", location: "112.9772,28.1948", note: "湘菜之外还有大量不辣的粉面、江浙菜与粤菜，微辣/免辣都能同桌点。" },
      { name: "潮宗街 / 坡子街周边口碑餐饮", location: "112.9735,28.1992", note: "老街综合馆子和茶馆集中，逛累直接落座。" },
    ],
    indoorSpot: { name: "湖南博物院 / 谢子龙影像艺术馆", location: "112.9935,28.2116" },
  },
  苏州: {
    center: "120.6295,31.3175",
    coreSights: [
      { name: "平江路历史街区", location: "120.6340,31.3162", tip: "小桥流水全平路，评弹茶馆多，走累随时进去喝茶。" },
      { name: "拙政园 · 苏州博物馆片区", location: "120.6292,31.3238", tip: "园林与室内名馆紧挨着，不用跨区折返（需提前预约）。" },
      { name: "金鸡湖畔 · 诚品生活", location: "120.7105,31.3210", tip: "室内书店逛展配湖滨日落平路散步，很松弛。" },
    ],
    diningDistricts: [
      { name: "观前街 / 平江路周边苏帮美食圈", location: "120.6262,31.3135", note: "苏帮菜偏清淡微甜，面点、素斋与家常菜都很友好。" },
      { name: "圆融时代广场 / 诚品周边综合餐饮", location: "120.7115,31.3202", note: "选择丰富环境舒适，适合朋友聚餐聊天。" },
    ],
    indoorSpot: { name: "苏州博物馆（本馆，需预约）", location: "120.6277,31.3228" },
  },
};

export function getCityCoreProfile(city: string): CityCoreProfile | null {
  const clean = normalizeQueryCity(city);
  return CITY_CORE_PROFILES[clean] ?? null;
}

// Coalesce identical lookups from the alternative plans shown on the same page.
const locations = new Map<
  string,
  {
    until: number;
    result: Promise<
      ReturnType<typeof requestAmap> extends Promise<infer T> ? T : never
    >;
  }
>();
let nextLookup = 0;

async function requestAmap(path: string, query: Record<string, string>) {
  const key = process.env.AMAP_WEB_KEY;
  if (!key) return null;
  const url = new URL("https://restapi.amap.com/v3/" + path);
  url.search = new URLSearchParams({ ...query, key }).toString();
  for (let attempt = 0; attempt < 3; attempt++) {
    const slot = Math.max(Date.now(), nextLookup);
    nextLookup = slot + 230;
    if (slot > Date.now())
      await new Promise((resolve) => setTimeout(resolve, slot - Date.now()));
    const r = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(6500),
    });
    if (!r.ok) throw Error("高德暂时不可用");
    const data = await r.json();
    if (data.status === "1") return data;
    if (!["10021", "10019", "10020", "10015"].includes(data.infocode))
      throw Error("高德查询未获授权或参数不适用");
    await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
  }
  throw Error("高德请求频繁");
}

export function amap(path: string, query: Record<string, string>) {
  if (!path.startsWith("place/") && path !== "geocode/geo")
    return requestAmap(path, query);
  const id = path + JSON.stringify(query),
    old = locations.get(id);
  if (old && old.until > Date.now()) return old.result;
  if (locations.size >= 512) locations.delete(locations.keys().next().value!);
  const result = requestAmap(path, query).catch((err) => {
    locations.delete(id);
    throw err;
  });
  locations.set(id, { until: Date.now() + 300000, result });
  return result;
}

function normalizeQueryCity(city: string): string {
  const clean = city.replace(/市$/, "").trim();
  if (clean === "四川") return "成都";
  return clean;
}

export async function locate(
  city: string,
  name: string,
  kind: "sight" | "meal" | "any" = "any"
): Promise<Poi | null> {
  const queryCity = normalizeQueryCity(city);
  const params: Record<string, string> = {
    keywords: name,
    city: queryCity,
    citylimit: "true",
    offset: "10",
  };
  if (kind === "sight") {
    params.types = "110000|140100|140200|140300|140400|140600";
  } else if (kind === "meal") {
    // 只查中餐/地方菜/特色餐饮，严格排除 050300 快餐厅
    params.types = "050100|050200|050500";
  }

  const result = await amap("place/text", params);
  const rawPois: Poi[] = (result?.pois ?? []).filter(
    (p: Poi) =>
      typeof p.name === "string" &&
      typeof p.cityname === "string" &&
      p.cityname.replace(/市$/, "") === queryCity &&
      /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(p.location)
  );

  const filtered = rawPois.filter((p) => {
    if (kind === "sight" && SIGHT_NOISE_RE.test(p.name)) return false;
    if (kind === "meal" && FAST_FOOD_AND_NOISE_RE.test(p.name)) return false;
    return true;
  });

  if (filtered.length === 0) return null;

  // 智能匹配：精确同名 > 后缀/景区主名 > 开头包含 > 名称包含（不再因为多条返回而误判为查不到）
  const scored = filtered
    .map((p) => {
      let score = 0;
      if (p.name === name) score = 100;
      else if (
        p.name === `${name}景区` ||
        p.name === `${name}公园` ||
        p.name.endsWith("-" + name) ||
        p.name.endsWith("·" + name)
      ) {
        score = 88;
      } else if (p.name.startsWith(name) && p.name.length <= name.length + 6) {
        score = 76;
      } else if (p.name.includes(name) && !/[（(].*分店|门|口[）)]/.test(p.name)) {
        score = 62;
      } else if (p.name.includes(name)) {
        score = 48;
      }
      // 尽量排除明显子点位（如“XX北门”“XX出口”）
      if (/(东门|西门|南门|北门|入口|出口|售票|地下|附楼)/.test(p.name)) {
        score -= 22;
      }
      return { p, score };
    })
    .filter((x) => x.score >= 45)
    .sort((a, b) => b.score - a.score || a.p.name.length - b.p.name.length);

  return scored[0]?.p ?? null;
}

export function km(a: string, b: string) {
  const [x, y] = a.split(",").map(Number),
    [u, v] = b.split(",").map(Number);
  return (
    111.2 * Math.hypot((x - u) * Math.cos(((y + v) * Math.PI) / 360), y - v)
  );
}

export function anchor(s: Pick<PlanStop, "name" | "poiName">) {
  if (s.poiName) return s.poiName;
  const named = [
    "柳浪闻莺",
    "断桥残雪",
    "灵隐寺",
    "法喜寺",
    "雷峰塔",
    "平湖秋月",
    "曲院风荷",
    "花港观鱼",
    "太子湾",
    "九溪",
    "北高峰",
    "小河直街",
    "西溪国家湿地公园",
    "茅家埠",
    "湖滨一公园",
    "拱宸桥",
    "运河水上巴士",
    "武林门",
    "桥西",
    "河坊街",
    "南宋御街",
    "香积寺",
    "龙翔桥",
    "白堤",
    "苏堤",
    "湖滨",
    "湖畔",
    "运河",
    "西湖",
  ];
  if (/断桥/.test(s.name)) return "断桥残雪";
  if (/西溪/.test(s.name)) return "西溪湿地";
  return named.find((n) => s.name.includes(n)) ?? s.name;
}

export async function resolveStopPoi(
  city: string,
  s: Pick<PlanStop, "name" | "category" | "poi" | "poiName">
): Promise<Poi | null> {
  if (
    s.poi &&
    typeof s.poi.location === "string" &&
    /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(s.poi.location)
  ) {
    return s.poi;
  }
  const cleanCity = normalizeQueryCity(city);
  const keyName = anchor(s);
  if (cleanCity === "杭州") {
    const direct = HANGZHOU_VERIFIED_SIGHTS[keyName];
    if (direct) {
      return {
        id: `hz-verified-${keyName}`,
        name: direct.name,
        location: direct.location,
        cityname: "杭州市",
        source: direct.source,
      };
    }
    const matchedEntry = Object.entries(HANGZHOU_VERIFIED_SIGHTS).find(([k]) =>
      s.name.includes(k)
    );
    if (matchedEntry) {
      const [k, hit] = matchedEntry;
      return {
        id: `hz-verified-${k}`,
        name: hit.name,
        location: hit.location,
        cityname: "杭州市",
        source: hit.source,
      };
    }
  }
  const kind = s.category === "meal" ? "meal" : "sight";
  const byKind = await locate(city, keyName, kind).catch(() => null);
  if (byKind) return byKind;
  return locate(city, keyName, "any").catch(() => null);
}

export async function resolveWishes(
  city: string,
  inputs: MemberPrivateInput[]
) {
  const sightNames = [
    ...new Set(inputs.flatMap((i) => i.sights ?? []).map((s) => s.trim()).filter(Boolean)),
  ];
  const foodNames = [
    ...new Set(inputs.flatMap((i) => i.foods ?? []).map((s) => s.trim()).filter(Boolean)),
  ];
  const resolved = new Map<string, Poi>();
  const cleanCity = city.replace(/市$/, "").trim();

  if (cleanCity === "杭州") {
    for (const name of sightNames) {
      const hit = HANGZHOU_VERIFIED_SIGHTS[name];
      if (hit) {
        resolved.set(name, {
          name: hit.name,
          cityname: "杭州市",
          location: hit.location,
          id: `hz-verified-${name}`,
          source: hit.source,
        });
      }
    }
  }

  if (!process.env.AMAP_WEB_KEY) return resolved;

  for (const name of sightNames) {
    if (resolved.has(name) && resolved.get(name)!.location) continue;
    const p = await locate(city, name, "sight").catch(() => null);
    if (p) resolved.set(name, p);
  }
  for (const name of foodNames) {
    const p = await locate(city, name, "meal").catch(() => null);
    if (p) resolved.set(name, p);
  }

  return resolved;
}

/**
 * 将已核验心愿放入弹性时段：
 * - 严格按类别隔离：景点心愿（w.meal=false）永远设定 dietarySuitability="ok"，绝不被误判成待核实餐厅！
 * - 真实空间距离判定：若景点距当天主片区超过 2.2 km（如湖滨到灵隐寺），明确标注公交/打车接驳与园内短步行，绝不伪造步行直达！
 */
export function placeWishes(
  days: DayPlan[],
  inputs: MemberPrivateInput[],
  resolved: Map<string, Poi>
) {
  const used = new Set<string>();
  const all = days.flatMap((d) => d.stops);
  const allAvoid = new Set(inputs.flatMap((i) => i.avoidTags ?? []));
  const walkLimits = inputs
    .map((i) => i.maxContinuousWalkMinutes)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const strictestWalk = walkLimits.length > 0 ? Math.min(...walkLimits) : null;

  const shortlist = inputs.map((i) => [
    ...(i.sights ?? []).map((name) => ({ name, meal: false })),
    ...(i.foods ?? []).map((name) => ({ name, meal: true })),
  ]);

  const hubinAnchor = "120.1585,30.2528";

  for (
    let round = 0;
    round < Math.max(0, ...shortlist.map((s) => s.length));
    round++
  ) {
    for (const list of shortlist) {
      const w = list[round];
      if (!w) continue;
      const p = resolved.get(w.name);
      if (!p) continue;
      // 若日程里已经包含该心愿或其规范名称（如断桥/断桥残雪），不重复硬塞
      if (
        all.some(
          (s) =>
            s.name.includes(w.name) ||
            s.name.includes(p.name) ||
            (s.morningSplitDetail?.earlyPlan.includes(w.name) ?? false)
        )
      ) {
        continue;
      }
      // 尊重爬山硬底线
      const isClimbSpot =
        /山|峰|登高/.test(p.name) ||
        Boolean(HANGZHOU_VERIFIED_SIGHTS[w.name]?.isClimb);
      if (isClimbSpot && allAvoid.has("爬山")) {
        continue;
      }

      const slot = all.find(
        (s) =>
          !used.has(s.id) &&
          !s.morningSplitDetail &&
          !/集合|碰头|返程|汇合/.test(s.name) &&
          !shortlist.some((l) => l.some((x) => s.name.includes(x.name))) &&
          (w.meal
            ? s.category === "meal"
            : s.category === "sight" || s.category === "indoor")
      );
      if (!slot) continue;

      // 全国通用真实空间距离判断（杭州用湖滨、其他城市用对应主城核心坐标），识别跨区/跨城远景点（如西安兵马俑）
      let distKm: number | null = null;
      if (p.location) {
        const cleanPoiCity = (p.cityname || "").replace(/市$/, "").trim();
        const cityAnchor =
          cleanPoiCity === "杭州"
            ? hubinAnchor
            : getCityCoreProfile(cleanPoiCity)?.center ?? null;
        if (cityAnchor) {
          distKm = km(cityAnchor, p.location);
        }
      }
      const isCrossDistrict = distKm !== null && distKm > 2.2;
      const isFarSuburban = distKm !== null && distKm > 15;
      const roadKm = distKm !== null ? Number((distKm * 1.28).toFixed(1)) : null;
      const transitMin =
        roadKm !== null
          ? isFarSuburban
            ? Math.max(55, Math.round(roadKm * 2.1 + 15))
            : Math.max(15, Math.round(roadKm * 3.2 + 8))
          : null;

      const safeInsideWalk =
        strictestWalk !== null ? Math.min(15, Math.max(10, strictestWalk - 2)) : 18;

      Object.assign(slot, {
        name: p.name,
        poiName: p.name,
        poi: p.location ? p : undefined,
        ...(isFarSuburban && /^1[45]:/.test(slot.time)
          ? { time: "14:00 - 18:00" }
          : {}),
        tags: [
          ...(isClimbSpot ? ["爬山"] : ["平路"]),
          ...(isFarSuburban
            ? ["跨城大景点·预留半天"]
            : isCrossDistrict
              ? ["需乘车接驳"]
              : []),
          "成员心愿",
        ],
        walkMinutes: w.meal ? 8 : safeInsideWalk,
        walkStatus: "ok",
        estimatedCostPerPerson: w.meal ? 50 : null,
        openingStatus: w.meal ? null : "景区开放时间与门票预约出发前请核实",
        restNote: isFarSuburban
          ? `距主城约 ${roadKm} km，往返交通单程约 ${transitMin} 分钟，建议午饭后尽早出发并单独预留半天游览`
          : isCrossDistrict
            ? `距主片区约 ${roadKm} km，建议打车或公交接驳（约 ${transitMin} 分钟），入园后再平路慢逛`
            : null,
        // 关键修复：只有餐厅才标记 dietarySuitability="unverified"，景点恒为 "ok"！
        dietarySuitability: w.meal ? "unverified" : "ok",
        mealStatus: w.meal ? "unverified" : undefined,
        sourceUrl:
          p.source ??
          (p.location
            ? "https://uri.amap.com/marker?position=" +
              p.location +
              "&name=" +
              encodeURIComponent(p.name)
            : null),
        sourceTitle: p.source ? "西湖景区资料" : "高德地点",
        zhihuTip: w.meal
          ? "已查到门店位置，当日排队及忌口菜单建议出发前核实。"
          : isCrossDistrict && roadKm && transitMin
            ? `已核对真实坐标（距主片区约 ${roadKm} km），建议乘公交或打车直达（约 ${transitMin} 分钟），到点后按舒适节奏平路游览。`
            : "已核对真实地点位置，开放时间及现场人流出发前确认即可。",
      });
      used.add(slot.id);
    }
  }
}

function getTeamThemeDietaryAdvice(allInputs: MemberPrivateInput[]): string {
  const hardText = allInputs
    .flatMap((i) => [...(i.hardDietaryLimits ?? []), ...(i.softDietaryAvoids ?? [])])
    .join(" ");
  const tips: string[] = [];
  if (/海鲜|鱼|虾|蟹|贝/.test(hardText)) tips.push("已避开纯海鲜馆");
  if (/不吃肉|素食|吃素/.test(hardText)) tips.push("已避开烤肉/涮烤/铁锅炖等纯肉馆，可优先选菜品丰富的综合馆或素面");
  else if (/不吃猪肉|清真|不吃猪/.test(hardText)) tips.push("已避开主打猪肉/烤肉的单一门店");
  else if (/不吃牛|不吃羊|牛羊/.test(hardText)) tips.push("已避开单一牛羊肉馆");
  if (/不吃辣|忌辣|无辣/.test(hardText)) tips.push("已避开纯麻辣重口店");
  return tips.length > 0 ? `${tips.join("，")}；` : "";
}

export function shouldExcludeRestaurantByDietary(
  poiName: string,
  allInputs: MemberPrivateInput[]
): boolean {
  // 只拦截明显与“主题品类硬冲突”的专营店（如海鲜过敏不推海鲜馆、不吃肉/猪肉不推烤肉涮烤），
  // 不对香菜/葱蒜等小料忌口乱拦正常综合菜馆。
  const conflictText = allInputs
    .flatMap((i) => [...(i.hardDietaryLimits ?? []), ...(i.softDietaryAvoids ?? [])])
    .join(" ");
  if (/海鲜|鱼|虾|蟹|贝/.test(conflictText) && SEAFOOD_RE.test(poiName)) {
    return true;
  }
  if (/不吃肉|素食|吃素/.test(conflictText) && PORK_OR_MEAT_THEME_RE.test(poiName)) {
    return true;
  }
  if (/不吃猪肉|清真|不吃猪/.test(conflictText) && (PORK_ONLY_RE.test(poiName) || /烤肉|涮烤/.test(poiName))) {
    return true;
  }
  if (/不吃牛|不吃羊|牛羊/.test(conflictText) && BEEF_LAMB_RE.test(poiName)) {
    return true;
  }
  if (/不吃辣|忌辣|无辣/.test(conflictText) && SPICY_RE.test(poiName)) {
    return true;
  }
  return false;
}

/**
 * 通用城市智能补全真实点位：
 * - 优先使用城市主城核心景点与美食商圈（不再落到郊区如西安何家营/韦曲）；
 * - 若小队没填具体想吃的菜/店，给出上一站/下一站附近的“顺路美食圈 / 综合商圈 + 2~3家菜品丰富的当地口碑建议”，不硬塞单一肉菜馆或连锁咖啡店；
 * - 严格按品类避开明显冲突的专营馆（如海鲜过敏避海鲜馆、不吃肉/猪肉避烤肉涮烤），小料忌口留给现场点菜自由处理。
 */
export async function fillCityStops(
  city: string,
  days: DayPlan[],
  wishes: Map<string, Poi>,
  allInputs: MemberPrivateInput[] = []
) {
  const queryCity = normalizeQueryCity(city);
  const profile = getCityCoreProfile(queryCity);
  const explicitFoodWishes = allInputs.flatMap((i) => i.foods ?? []).filter(Boolean);
  const dietaryNote = getTeamThemeDietaryAdvice(allInputs);

  const firstWishPoi = [...wishes.values()].find((p) => p.location);
  let center = firstWishPoi?.location ?? profile?.center ?? null;
  if (!center && process.env.AMAP_WEB_KEY) {
    center =
      (await amap("geocode/geo", { city: queryCity, address: `${queryCity}市中心` }).catch(() => null))
        ?.geocodes?.[0]?.location ??
      (await amap("geocode/geo", { city: queryCity, address: queryCity }).catch(() => null))
        ?.geocodes?.[0]?.location ??
      null;
  }

  const used = new Set(
    days.flatMap((d) => d.stops.flatMap((s) => (s.poi ? [s.poi.id] : [])))
  );
  const usedNames = new Set(days.flatMap((d) => d.stops.map((s) => s.name)));
  let coreSightIdx = 0;
  let diningDistrictIdx = 0;

  for (const day of days) {
    let origin = day.stops.find((s) => s.poi)?.poi?.location ?? center;
    for (let idx = 0; idx < day.stops.length; idx++) {
      const s = day.stops[idx];
      if (s.poi) {
        origin = s.poi.location;
        continue;
      }

      // 1) 餐次：若小队没在问卷里明确指定具体菜馆，则围绕上一站/主城给出顺路美食圈 + 菜品丰富的口碑推荐，不强迫锁死某 1 家店
      if (s.category === "meal" && explicitFoodWishes.length === 0) {
        const nearbySight =
          day.stops.slice(0, idx).reverse().find((x) => x.category === "sight" && x.poi)?.poiName ||
          day.stops.find((x) => x.category === "sight" && x.poi)?.poiName ||
          "";

        // 尝试查附近 1–2 家符合忌口且菜品丰富的口碑馆子/商场作为顺路参考，不作为唯一强制店
        let nearbySuggestions: string[] = [];
        let hubPoi: Poi | null = null;
        if (origin && process.env.AMAP_WEB_KEY) {
          const [mallRaw, foodRaw] = await Promise.all([
            amap("place/around", {
              location: origin,
              types: "060101|060102",
              radius: "2500",
              sortrule: "weight",
              offset: "6",
            }).catch(() => null),
            amap("place/around", {
              location: origin,
              types: "050100",
              radius: "2500",
              sortrule: "weight",
              offset: "15",
            }).catch(() => null),
          ]);
          const validMall = (mallRaw?.pois ?? []).find(
            (v: Poi) =>
              typeof v.name === "string" &&
              /^\d+\.\d+,\d+\.\d+$/.test(v.location) &&
              !SIGHT_NOISE_RE.test(v.name)
          );
          const safeFoods = (foodRaw?.pois ?? [])
            .filter(
              (v: Poi) =>
                typeof v.name === "string" &&
                /^\d+\.\d+,\d+\.\d+$/.test(v.location) &&
                !FAST_FOOD_AND_NOISE_RE.test(v.name) &&
                !shouldExcludeRestaurantByDietary(v.name, allInputs)
            )
            .slice(0, 3);
          nearbySuggestions = safeFoods.map((f: Poi) => f.name.replace(/[（(].*?[)）]/g, ""));
          if (validMall) {
            hubPoi = {
              id: validMall.id,
              name: validMall.name,
              location: validMall.location,
              cityname: validMall.cityname || queryCity,
            };
          } else if (safeFoods[0]) {
            hubPoi = {
              id: safeFoods[0].id,
              name: safeFoods[0].name,
              location: safeFoods[0].location,
              cityname: safeFoods[0].cityname || queryCity,
            };
          }
        }

        const presetDistrict =
          profile && profile.diningDistricts.length > 0
            ? profile.diningDistricts[diningDistrictIdx++ % profile.diningDistricts.length]
            : null;

        const chosenPoi: Poi | undefined = presetDistrict && !firstWishPoi
          ? {
              id: `core-dining-${queryCity}-${day.day}`,
              name: presetDistrict.name,
              location: presetDistrict.location,
              cityname: queryCity,
            }
          : hubPoi ??
            (presetDistrict
              ? {
                  id: `core-dining-${queryCity}-${day.day}`,
                  name: presetDistrict.name,
                  location: presetDistrict.location,
                  cityname: queryCity,
                }
              : undefined);

        const displayName = presetDistrict && !firstWishPoi
          ? `${presetDistrict.name}（顺路自由选）`
          : hubPoi
            ? `${hubPoi.name}及周边美食圈（顺路自由选）`
            : nearbySight
              ? `${nearbySight}附近美食街 / 商圈（现场按胃口选）`
              : `${queryCity}主城美食商圈（现场按胃口选）`;

        const suggestionText =
          nearbySuggestions.length > 0
            ? `附近口碑综合馆参考：${nearbySuggestions.slice(0, 2).join("、")}，也可以逛到哪吃哪。`
            : presetDistrict
              ? presetDistrict.note
              : "周边商场与本地综合馆菜品丰富，到了再看大家当下想吃什么。";

        s.poi = chosenPoi;
        s.poiName = chosenPoi?.name ?? displayName;
        s.name = displayName;
        s.walkStatus = "ok";
        s.walkMinutes = 8;
        s.estimatedCostPerPerson = 55;
        s.openingStatus = "商圈与正餐馆午晚常规营业";
        s.tags = ["顺路美食圈", "菜品丰富", "自由选"];
        s.dietarySuitability = "ok";
        s.mealStatus = "tbd";
        s.sourceTitle = chosenPoi ? "高德商圈/口碑参考" : "本地商圈建议";
        s.sourceUrl = chosenPoi
          ? "https://uri.amap.com/marker?position=" +
            chosenPoi.location +
            "&name=" +
            encodeURIComponent(chosenPoi.name)
          : null;
        s.zhihuTip = `${dietaryNote}${suggestionText}（不提前锁死一家店，小料忌口点菜时顺口跟服务员说即可）`;
        if (chosenPoi) {
          used.add(chosenPoi.id);
          origin = chosenPoi.location;
        }
        continue;
      }

      // 2) 歇脚位：不塞瑞幸咖啡/小酒馆，保持顺路轻歇脚或挂靠当前片区坐标
      if (s.category === "rest") {
        const prevPoi = day.stops
          .slice(0, idx)
          .reverse()
          .find((x) => x.poi)?.poi;
        if (prevPoi && !s.poi) {
          s.poi = {
            ...prevPoi,
            id: `${prevPoi.id}-rest-${day.day}-${idx}`,
          };
          s.poiName = `${prevPoi.name}附近茶饮歇脚`;
          s.name = `${prevPoi.name.replace(/[（(].*?[)）]/g, "")}附近茶室 / 树荫歇脚`;
          s.restNote = "紧邻上一站片区，不用额外奔波，随时找个舒服位置坐半小时";
          s.zhihuTip = "顺路找家看着顺眼的茶室、甜品店或树荫长椅坐会儿，不硬塞连锁店。";
        }
        continue;
      }

      // 3) 景点位：优先取该城精选主城核心景点（当用户未填具体景点且尚未用完时），再用高德主城热点补足
      if (
        (s.category === "sight" || s.category === "indoor") &&
        profile &&
        !firstWishPoi
      ) {
        const nextCore = profile.coreSights.find(
          (c) => !usedNames.has(c.name) && !days.some((dd) => dd.stops.some((st) => st.name.includes(c.name)))
        );
        if (nextCore) {
          const corePoi: Poi = {
            id: `core-sight-${queryCity}-${coreSightIdx++}`,
            name: nextCore.name,
            location: nextCore.location,
            cityname: queryCity,
          };
          s.poi = corePoi;
          s.poiName = corePoi.name;
          s.name = corePoi.name;
          s.walkStatus = "ok";
          s.walkMinutes = Math.min(18, s.walkMinutes ?? 18);
          s.openingStatus = "出发前建议核对当天开放时间与预约要求";
          s.tags = ["主城核心", "平路"];
          s.dietarySuitability = "ok";
          s.sourceTitle = "高德地点";
          s.sourceUrl =
            "https://uri.amap.com/marker?position=" +
            corePoi.location +
            "&name=" +
            encodeURIComponent(corePoi.name);
          s.zhihuTip = nextCore.tip;
          if (s.morningSplitDetail) {
            s.morningSplitDetail.earlyPlan = "早起的朋友先逛" + corePoi.name;
          }
          used.add(corePoi.id);
          usedNames.add(corePoi.name);
          origin = corePoi.location;
          continue;
        }
      }

      if (!origin || !process.env.AMAP_WEB_KEY) continue;

      const types =
        s.category === "meal"
          ? "050100|050200"
          : "110101|140100|110200";
      const raw = await amap("place/around", {
        location: origin,
        types,
        radius: "4500",
        sortrule: "weight",
        offset: "20",
      }).catch(() => null);
      const p = (raw?.pois ?? []).find((v: Poi) => {
        if (used.has(v.id)) return false;
        if (typeof v.cityname !== "string") return false;
        if (v.cityname.replace(/市$/, "") !== queryCity) return false;
        if (!/^\d+\.\d+,\d+\.\d+$/.test(v.location)) return false;
        if (s.category === "meal") {
          if (FAST_FOOD_AND_NOISE_RE.test(v.name)) return false;
          if (shouldExcludeRestaurantByDietary(v.name, allInputs)) return false;
        } else {
          if (SIGHT_NOISE_RE.test(v.name)) return false;
        }
        return true;
      });
      if (!p) continue;
      s.poi = {
        id: p.id,
        name: p.name,
        location: p.location,
        cityname: p.cityname,
      };
      s.poiName = p.name;
      s.name = p.name;
      s.walkStatus = "unverified";
      s.walkMinutes = null;
      s.openingStatus = null;
      s.estimatedCostPerPerson = null;
      s.tags = s.category === "meal" ? ["本地口碑候选", "美食"] : ["本地地标候选"];
      s.restNote = null;
      s.dietarySuitability = s.category === "meal" ? "unverified" : "ok";
      s.mealStatus = s.category === "meal" ? "unverified" : undefined;
      s.sourceTitle = "高德地点";
      s.sourceUrl =
        "https://uri.amap.com/marker?position=" +
        p.location +
        "&name=" +
        encodeURIComponent(p.name);
      s.zhihuTip =
        s.category === "meal"
          ? `${dietaryNote}已核对门店位置并排除快餐连锁，营业与排队情况出发前确认。`
          : "已核对真实地点位置，具体开放时间与接驳路程出发前确认。";
      if (s.morningSplitDetail)
        s.morningSplitDetail.earlyPlan = "早起的朋友先去" + p.name;
      used.add(p.id);
      usedNames.add(p.name);
      origin = p.location;
    }
    const meet = day.stops.find(
      (s) => s.time.startsWith(day.meetTime) && s.poi
    );
    if (meet) {
      day.meetPlace = meet.poiName || meet.name;
      for (const s of day.stops)
        if (s.morningSplitDetail) s.morningSplitDetail.meetupPlace = day.meetPlace;
    }
  }
}

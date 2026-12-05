import type { PlanStop } from "./types";

export interface PrepChecklistItem {
  id: string;
  tag: "门票/预约" | "随身物品" | "行前提醒";
  text: string;
}

export interface StopCompanionGuide {
  foxWhisper: string;
  ticketSummary: string;
  needsReservation: boolean;
  highlights: string[];
  prepItems: PrepChecklistItem[];
}

/**
 * 为每个行程站点生成自然、实用、无 AI 味套话的「知伴随行锦囊」与可勾选防漏准备清单。
 * 涉及门票、预约、营业与排队均保持诚实边界，标注以景区/门店当日公告为准。
 */
export function getStopCompanionGuide(
  stop: PlanStop,
  city: string
): StopCompanionGuide {
  const n = stop.name;

  if (/断桥|白堤|拍晨光|晨光/.test(n)) {
    return {
      foxWhisper: "早上这阵人少光柔，先拍够照再慢慢去和大家碰头，不赶时间。",
      ticketSummary: "免费开放 · 无需门票预约",
      needsReservation: false,
      highlights: [
        "从断桥往白堤方向走全程平路，沿途每隔十几分钟就有湖边长椅可以歇脚。",
        "想避开逆光或人流，站在锦带桥附近往宝石山和湖面拍更有层次。",
        "如果是分头行动，提前 20 分钟在群里发一声出发消息，午饭碰头最顺。",
      ],
      prepItems: [
        { id: "jacket", tag: "随身物品", text: "带件薄外套（早晨湖边风略凉）" },
        { id: "shoes", tag: "随身物品", text: "穿舒服的平底鞋" },
        { id: "powerbank", tag: "随身物品", text: "充电宝充满电（早上拍照掉电快）" },
        { id: "meetup", tag: "行前提醒", text: "确认好中午和队友碰头的具体出口" },
      ],
    };
  }

  if (/湖滨一公园|全员在湖滨/.test(n)) {
    return {
      foxWhisper: "大家都醒透了再集合，沿着湖边树荫慢慢走，节奏最舒服。",
      ticketSummary: "免费开放 · 无需门票",
      needsReservation: false,
      highlights: [
        "地铁龙翔桥站出来几步就到湖岸平路，适合作为全队第一站集合点。",
        "一公园到二公园沿岸能看游船与对岸群山，人多时往南多走两百米会清净不少。",
      ],
      prepItems: [
        { id: "exit", tag: "行前提醒", text: "定好具体集合地标（如龙翔桥 C 口湖边牌坊旁）" },
        { id: "umbrella", tag: "随身物品", text: "随身带晴雨两用伞（湖边天气变得快）" },
        { id: "water", tag: "随身物品", text: "带小瓶水，走路随时补水" },
      ],
    };
  }

  if (/片儿川|面馆|顺路简餐|杭帮家常菜|家常面|安心餐厅|素食|餐/.test(n) || stop.category === "meal") {
    return {
      foxWhisper: "饿着肚子等位最容易心烦，到店先看排号，要等太久咱随时换附近那家。",
      ticketSummary: stop.estimatedCostPerPerson
        ? `人均参考约 ¥${stop.estimatedCostPerPerson} · 实际以门店菜单为准`
        : "丰俭由人 · 以门店菜单与现场等位为准",
      needsReservation: false,
      highlights: [
        /片儿川|面/.test(n)
          ? "片儿川配料通常是雪菜、笋片和瘦肉，不喜欢猪油或偏咸可以点单时先嘱咐。"
          : "朋友聚餐建议先点 2–3 道招牌菜分着吃，不够再加，口味更好照顾。",
        "饭点高峰（12:00–13:15）热门老店容易排长队，提前或错峰 20 分钟能省下不少时间。",
      ],
      prepItems: [
        { id: "queue", tag: "行前提醒", text: "出发前在地图/点评软件看一眼当日营业与实时等位" },
        { id: "diet", tag: "行前提醒", text: "如有过敏或忌口，点单前务必和店员核对汤底配料" },
        { id: "tissue", tag: "随身物品", text: "随身备一包纸巾或湿巾" },
      ],
    };
  }

  if (/树荫茶座|临湖长椅|歇脚点|咖啡/.test(n) && !/柳浪闻莺/.test(n)) {
    return {
      foxWhisper: "走到这儿正好坐下吹会儿风、喝口茶，歇够了再聊下一站怎么走。",
      ticketSummary: "湖边长椅免费 · 茶座/咖啡以现场价目为准",
      needsReservation: false,
      highlights: [
        "这站专门用来缓冲体力，不用急着打卡赶路，拍完刚才的照片也能顺便整理一下。",
        "如果这时有人觉得走累了或天色转阴，可以直接在「旅途中」发起公开商量换轻松路线。",
      ],
      prepItems: [
        { id: "check-energy", tag: "行前提醒", text: "顺便问一句大家下午体力，累了就早点减站" },
        { id: "charge", tag: "随身物品", text: "坐着歇脚时给手机顺手补个电" },
      ],
    };
  }

  if (/柳浪闻莺|南山路/.test(n)) {
    return {
      foxWhisper: "这段树荫多、草坪开阔，走累了拐进南山路就能找到咖啡馆坐下。",
      ticketSummary: "公园免费开放 · 无需门票（节假日限流以公告为准）",
      needsReservation: false,
      highlights: [
        "沿湖柳树与大片草坪很适合慢走聊天，下午三四点斜阳打在湖面上最柔和。",
        "终点紧挨南山路，想继续逛展或直接坐咖啡馆歇脚、打车吃晚饭都顺路。",
      ],
      prepItems: [
        { id: "sun", tag: "随身物品", text: "晴天备遮阳伞或墨镜（湖岸反射光较强）" },
        { id: "mosquito", tag: "随身物品", text: "春夏傍晚水边草坪建议带小瓶驱蚊水" },
        { id: "shoes-d1", tag: "随身物品", text: "尽量轻装少背重包，保留晚间体力" },
      ],
    };
  }

  if (/小河直街|桥西/.test(n)) {
    return {
      foxWhisper: "运河边全是平路，小店一家挨一家，挑有眼缘的钻进去慢慢逛就行。",
      ticketSummary: "街区免费开放 · 无需门票（小店营业以现场为准）",
      needsReservation: false,
      highlights: [
        "沿运河支流的老房子与石板巷很好拍，上午 10:30 左右比午后清净不少。",
        "如果大家想逛的文创店、茶铺不一样，可以约好 40 分钟后在巷口茶馆碰头。",
      ],
      prepItems: [
        { id: "flatshoes", tag: "随身物品", text: "穿防滑平底鞋（老街石板路遇雨略滑）" },
        { id: "shops", tag: "行前提醒", text: "部分独立小店上午 11 点后才开门，不必赶太早" },
        { id: "umbrella-d2", tag: "随身物品", text: "随身带轻便雨具" },
      ],
    };
  }

  if (/水上巴士|武林门|拱宸桥/.test(n)) {
    return {
      foxWhisper: "花几块钱坐船看运河两岸，完全不费腿，最适合下午放松。",
      ticketSummary: "参考票价 ¥3 · 无需提前买票，以码头现场公告为准",
      needsReservation: true,
      highlights: [
        "水上巴士 1 号线串联武林门与拱宸桥，靠窗或船尾视野开阔，风吹着很舒服。",
        "热门周末下午容易满员顺延下一班，看清开船方向别排错队。",
      ],
      prepItems: [
        { id: "code", tag: "门票/预约", text: "提前备好支付宝/微信杭州公交乘车码（或零钱）" },
        { id: "early-dock", tag: "行前提醒", text: "班次约 30 分钟一班，建议提前 10–15 分钟到码头排队" },
        { id: "wind", tag: "随身物品", text: "备件防风薄外套或遮阳帽（船上风略大）" },
      ],
    };
  }

  if (/西溪|茅家埠/.test(n)) {
    return {
      foxWhisper: "第 3 天体力通常会回落，坐船慢游水乡，既能看景又不费脚。",
      ticketSummary: "门票与船票需提前核对 · 以景区官方公告为准",
      needsReservation: true,
      highlights: [
        "优先选电瓶船或摇橹船串联核心水域，靠岸后再走短段木栈道。",
        "如果下午要赶返程车次，玩完核心一段就提前叫车，避开景区散场拥堵。",
      ],
      prepItems: [
        { id: "xixi-ticket", tag: "门票/预约", text: "提前在官方渠道核对门票与船票是否需要预约" },
        { id: "idcard", tag: "随身物品", text: "携带有效身份证件（入园或优惠票核验）" },
        { id: "last-boat", tag: "行前提醒", text: "入园先记一下返程末班船时间" },
        { id: "bug", tag: "随身物品", text: "湿地植被多，带防晒与驱蚊用品" },
      ],
    };
  }

  if (/博物馆|美术馆|展馆|室内/.test(n) || stop.category === "indoor") {
    return {
      foxWhisper: "室内逛展不怕晒也不怕淋雨，记得提前确认预约名额和闭馆日。",
      ticketSummary: "多数场馆需预约 · 票价与闭馆日以官方公告为准",
      needsReservation: true,
      highlights: [
        "热门场馆一般周一闭馆（节假日除外），进门可以先拿一份导览图挑重点展厅。",
        "逛完可以在场馆文创区盖章或去休息区歇脚碰头。",
      ],
      prepItems: [
        { id: "reserve", tag: "门票/预约", text: "提前在场馆官方小程序/公众号核对预约与放票时间" },
        { id: "id", tag: "随身物品", text: "带好身份证原件（刷证入馆）" },
        { id: "coat", tag: "随身物品", text: "展厅空调偏凉，可带件薄衫" },
      ],
    };
  }

  if (/伴手礼|返程|高铁|机场/.test(n)) {
    return {
      foxWhisper: "返程留足路程缓冲，别踩点狂奔，退房前顺手核对下证件和充电器。",
      ticketSummary: "按需购买 · 车次/航班以票面为准",
      needsReservation: false,
      highlights: [
        "特产糕点优先挑保质期够长、方便携带的盒装，液体或低温食品注意安检限制。",
        "行李如果寄存在酒店，提前把回酒店取包的时间也算进出发节点里。",
      ],
      prepItems: [
        { id: "checkout", tag: "行前提醒", text: "退房检查身份证、充电器、耳机与房卡" },
        { id: "buffer", tag: "行前提醒", text: "预留至少 40–60 分钟交通与安检缓冲时间" },
        { id: "ticket-back", tag: "门票/预约", text: "确认返程车票/机票站名与检票口" },
      ],
    };
  }

  return {
    foxWhisper: `到了${city}这一站按大家舒服的节奏慢慢逛，走累了随时在附近坐下歇脚。`,
    ticketSummary:
      stop.openingStatus || "开放时间与是否需购票/预约，出发前请以官方公告为准",
    needsReservation: /预约|票|馆|船/.test(n),
    highlights: [
      stop.zhihuTip || `建议先在附近主街/核心观景点逛一圈，留出 20 分钟自由拍照或歇脚。`,
      "如果同行人兴趣略有不同，可以约好集合时间与醒目地标，短时分头逛再汇合。",
    ],
    prepItems: [
      { id: "check-open", tag: "门票/预约", text: "出发前核对当日开放时间及是否需要提前预约" },
      { id: "essentials", tag: "随身物品", text: "带上身份证件、充电宝和晴雨伞" },
      { id: "walk-shoes", tag: "随身物品", text: "穿合脚平底鞋，预留饮水" },
    ],
  };
}

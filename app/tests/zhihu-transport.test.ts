import assert from "node:assert/strict";
import test from "node:test";
import {
  askZhida,
  clearZhihuMemoryCache,
  searchGlobal,
  searchZhihu,
  stripHtmlHighlight,
} from "../src/lib/zhihu";

test("stripHtmlHighlight 去除 <em> 高亮标签并压缩空白", () => {
  assert.equal(
    stripHtmlHighlight("杭州<em>西湖</em>  慢游<em>避坑</em>攻略"),
    "杭州西湖 慢游避坑攻略"
  );
});

test("searchZhihu 在配置 ZHIHU_ACCESS_SECRET 时走官方 HTTP API 并携带标准鉴权头", async () => {
  const prevSecret = process.env.ZHIHU_ACCESS_SECRET;
  const prevFallback = process.env.ZHIHU_ALLOW_CLI_FALLBACK;
  const origFetch = globalThis.fetch;

  let capturedUrl = "";
  let capturedHeaders: Record<string, string> = {};
  let fetchCalls = 0;

  process.env.ZHIHU_ACCESS_SECRET = "test-secret-unit";
  process.env.ZHIHU_ALLOW_CLI_FALLBACK = "false";
  clearZhihuMemoryCache();

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    fetchCalls += 1;
    capturedUrl = String(input);
    capturedHeaders = (init?.headers as Record<string, string>) || {};
    return new Response(
      JSON.stringify({
        Code: 0,
        Message: "success",
        Data: {
          HasMore: false,
          Items: [
            {
              Title: "杭州<em>西湖</em>平路散步推荐",
              AuthorName: "西湖散步客",
              ContentText: "<em>柳浪闻莺</em>全程平路树荫多，很适合朋友聊天慢逛。",
              Url: "https://www.zhihu.com/answer/123456",
              VoteUpCount: 321,
            },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const res = await searchZhihu("杭州 西湖 慢游", 99);
    assert.equal(res.ok, true);
    assert.equal(res.transport, "http");
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].title, "杭州西湖平路散步推荐");
    assert.equal(
      res.items[0].contentText,
      "柳浪闻莺全程平路树荫多，很适合朋友聊天慢逛。"
    );

    const parsedUrl = new URL(capturedUrl);
    assert.equal(parsedUrl.pathname, "/api/v1/content/zhihu_search");
    assert.equal(parsedUrl.searchParams.get("Query"), "杭州 西湖 慢游");
    // zhihu_search 最大 Count 为 10
    assert.equal(parsedUrl.searchParams.get("Count"), "10");
    assert.equal(capturedHeaders["Authorization"], "Bearer test-secret-unit");
    assert.ok(Number(capturedHeaders["X-Request-Timestamp"]) > 1700000000);

    // 二次查询命中内存缓存，不重复消耗额度
    const res2 = await searchZhihu("杭州 西湖 慢游", 99);
    assert.equal(res2.transport, "cache");
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = origFetch;
    if (prevSecret === undefined) delete process.env.ZHIHU_ACCESS_SECRET;
    else process.env.ZHIHU_ACCESS_SECRET = prevSecret;
    if (prevFallback === undefined) delete process.env.ZHIHU_ALLOW_CLI_FALLBACK;
    else process.env.ZHIHU_ALLOW_CLI_FALLBACK = prevFallback;
    clearZhihuMemoryCache();
  }
});

test("searchGlobal 与 askZhida 正确调用官方 HTTP 端点与参数限制", async () => {
  const prevSecret = process.env.ZHIHU_ACCESS_SECRET;
  const prevFallback = process.env.ZHIHU_ALLOW_CLI_FALLBACK;
  const origFetch = globalThis.fetch;

  const urls: string[] = [];
  let zhidaBody = "";

  process.env.ZHIHU_ACCESS_SECRET = "test-secret-unit-2";
  process.env.ZHIHU_ALLOW_CLI_FALLBACK = "false";
  clearZhihuMemoryCache();

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    urls.push(u);
    if (u.includes("/global_search")) {
      return new Response(
        JSON.stringify({
          Code: 0,
          Message: "success",
          Data: {
            HasMore: false,
            Items: [
              {
                Title: "西湖景区官方开放公告",
                AuthorName: "官网",
                ContentText: "柳浪闻莺公园全天免费开放。",
                Url: "https://example.com/westlake",
                VoteUpCount: 0,
              },
            ],
          },
        }),
        { status: 200 }
      );
    }
    zhidaBody = String(init?.body || "");
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              role: "assistant",
              content: "这两套方案都避开了爬坡，上午分头或十一点汇合都很轻松。",
            },
          },
        ],
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const gRes = await searchGlobal("杭州 开放时间", 50);
    assert.equal(gRes.ok, true);
    assert.equal(gRes.transport, "http");
    const gUrl = new URL(urls[0]);
    assert.equal(gUrl.searchParams.get("Count"), "20");
    assert.equal(gUrl.searchParams.get("SearchDB"), "all");

    const zRes = await askZhida("测试问题", "zhida-fast-1p5");
    assert.equal(zRes.ok, true);
    assert.equal(zRes.transport, "http");
    assert.ok(zRes.text.includes("避开了爬坡"));
    const bodyObj = JSON.parse(zhidaBody);
    assert.deepEqual(Object.keys(bodyObj).sort(), ["messages", "model", "stream"]);
    assert.equal(bodyObj.stream, false);
  } finally {
    globalThis.fetch = origFetch;
    if (prevSecret === undefined) delete process.env.ZHIHU_ACCESS_SECRET;
    else process.env.ZHIHU_ACCESS_SECRET = prevSecret;
    if (prevFallback === undefined) delete process.env.ZHIHU_ALLOW_CLI_FALLBACK;
    else process.env.ZHIHU_ALLOW_CLI_FALLBACK = prevFallback;
    clearZhihuMemoryCache();
  }
});

import { NextResponse } from "next/server";
import { getZhihuTransportStatus } from "@/lib/zhihu";
import { getStorageMode } from "@/lib/store";

export async function GET() {
  const zhihu = getZhihuTransportStatus();
  const storage = getStorageMode();

  return NextResponse.json({
    ok: true,
    zhihu,
    storage,
    note:
      zhihu.preferredTransport === "http"
        ? "已启用知乎开放平台官方 HTTP API（云端与本地通用）"
        : zhihu.preferredTransport === "cli"
          ? "当前使用本地 zhihu-cli.exe；部署到公网前请在环境变量配置 ZHIHU_ACCESS_SECRET"
          : "暂未配置 ZHIHU_ACCESS_SECRET 且无本地 CLI，将自动降级为内置示例数据",
  });
}

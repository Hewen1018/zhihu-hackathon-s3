import { headers } from "next/headers";
import { CommunityClient } from "@/components/CommunityClient";
import { getCommunityUserId, listCommunityPosts } from "@/lib/communityStore";

export const dynamic = "force-dynamic";

export default async function CommunityPage() {
  const req = new Request("http://localhost", { headers: await headers() });
  const viewerId = getCommunityUserId(req);
  const posts = listCommunityPosts(viewerId);
  return <CommunityClient initialPosts={posts} />;
}

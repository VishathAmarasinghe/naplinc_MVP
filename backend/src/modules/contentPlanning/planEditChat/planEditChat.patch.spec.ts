import assert from "assert";
import {
  applyAllowListedPatches,
  extractPostsArray,
  hashJson,
  isAllowListedPatchPath,
} from "./planEditChat.patch";

export function runPlanEditChatPatchSpecs(): void {
  assert(isAllowListedPatchPath("/posts/posts/0/hook"));
  assert(isAllowListedPatchPath("/strategy"));
  assert(!isAllowListedPatchPath("/posts/evil"));

  const draft: Record<string, unknown> = {
    posts: { posts: [{ title: "A", hook: "old" }] },
  };
  const { nextFinal, changedPaths } = applyAllowListedPatches(draft, null, [
    { op: "replace", path: "/posts/posts/0/hook", value: "new" },
  ]);
  const posts = extractPostsArray(nextFinal);
  assert(posts && (posts[0] as { hook: string }).hook === "new");
  assert(changedPaths.includes("/posts/posts/0/hook"));

  const h1 = hashJson({ a: 1 });
  const h2 = hashJson({ a: 1 });
  const h3 = hashJson({ a: 2 });
  assert(h1 === h2);
  assert(h1 !== h3);

  const draft2: Record<string, unknown> = {
    posts: { posts: [{ title: "A" }, { title: "B" }, { title: "C" }] },
  };
  const rmMid = applyAllowListedPatches(draft2, null, [{ op: "remove", path: "/posts/posts/1" }]);
  const postsMid = extractPostsArray(rmMid.nextFinal);
  assert(postsMid && postsMid.length === 2 && (postsMid[1] as { title: string }).title === "C");

  const draft3: Record<string, unknown> = {
    posts: { posts: [{ title: "Only" }] },
  };
  const rmLastForbidden = applyAllowListedPatches(draft3, null, [{ op: "remove", path: "/posts/posts/0" }]);
  const postsLast = extractPostsArray(rmLastForbidden.nextFinal);
  assert(postsLast && postsLast.length === 0);
  assert(isAllowListedPatchPath("/posts/posts/0", "remove"));
  assert(!isAllowListedPatchPath("/posts/posts/0/hook", "remove"));
}

if (require.main === module) {
  runPlanEditChatPatchSpecs();
  console.log("planEditChat.patch.spec OK");
}
